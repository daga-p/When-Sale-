import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { shopsForCountry } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { dkimSign } from 'mailauth/lib/dkim/sign';
import { parseEmail, proofOfSender, signedBySender, type DnsResolver } from './mail/eml';
import { FolderMailbox } from './mail/folder';
import { describeFailure } from './mail/imap';
import { emptyState } from './model';
import { runCountry } from './pipeline';
import { countryOfRecipients, emailToText, shopOfSender } from './sources/newsletter';
import { FakeExtractor, FakeFetcher, FakeMailbox, extracted, newsletter } from './testing';

const now = new Date('2026-12-22T12:00:00Z');
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
const spain = shopsForCountry('ES');
const zara = spain.find((shop) => shop.id === 'zara-es')!;

const UNSIGNED = [
  'Authentication-Results: mx.example.com; dkim=pass header.d=email.zara.com',
  'Delivered-To: news-es@example.com',
  'From: ZARA <news@email.zara.com>',
  'To: news-es@example.com',
  'Subject: =?UTF-8?Q?Rebajas:_hasta_50%_=F0=9F=8E=89?=',
  'Date: Tue, 22 Dec 2026 09:00:00 +0100',
  'Message-ID: <abc123@email.zara.com>',
  'MIME-Version: 1.0',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<html><body><img alt="Rebajas hasta 50%" src="a.jpg"><p>Hasta el 27 de diciembre.</p>',
  '<a href="https://click.email.zara.com/track/123">Comprar</a></body></html>',
  '',
].join('\r\n');

// A real DKIM key pair, with the public half served by a pretend DNS.
const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicKey = keys.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const dns: Record<string, string> = { 's1._domainkey.email.zara.com': `v=DKIM1; k=rsa; p=${publicKey}` };
const resolver: DnsResolver = async (name) => {
  const record = dns[name];
  if (!record) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
  return [[record]];
};

async function signed(message: string, signingDomain = 'email.zara.com', expires?: Date): Promise<string> {
  const { signatures, errors } = await dkimSign(message, {
    signTime: now,
    ...(expires ? { expires } : {}),
    signatureData: [
      { signingDomain, selector: 's1', privateKey: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string },
    ],
  });
  expect(errors).toEqual([]);
  return signatures + message;
}

describe('reading an email', () => {
  it('takes the sender, the address it was sent to, the subject and the words from a raw email', async () => {
    const email = await parseEmail(await signed(UNSIGNED), now, { resolver });
    expect(email).toMatchObject({
      id: '<abc123@email.zara.com>',
      from: 'news@email.zara.com',
      to: ['news-es@example.com'],
      subject: 'Rebajas: hasta 50% 🎉',
      receivedAt: '2026-12-22T08:00:00.000Z',
      authenticated: true,
    });
    const text = emailToText(email);
    expect(text).toContain('Subject: Rebajas: hasta 50%');
    expect(text).toContain('[image: Rebajas hasta 50%]');
    expect(text).not.toContain('click.email.zara.com');
  });

  it('does not let the sender date an email after its arrival', async () => {
    const email = await parseEmail(UNSIGNED.replace('22 Dec 2026', '30 Dec 2026'), now, { resolver });
    expect(email.receivedAt).toBe(now.toISOString());
  });

  it('believes the signature and nothing else about who sent an email', async () => {
    const genuine = await signed(UNSIGNED);
    expect(await signedBySender(genuine, 'email.zara.com', resolver)).toBe(true);
    // A signature by the parent or a sister domain of the sender still counts.
    expect(await signedBySender(genuine, 'zara.com', resolver)).toBe(true);
    // No signature: a header that claims a pass is only the sender's own word.
    expect(await signedBySender(UNSIGNED, 'email.zara.com', resolver)).toBe(false);
    // Changed after it was signed.
    expect(await signedBySender(genuine.replace('hasta 50%"', 'hasta 90%"'), 'email.zara.com', resolver)).toBe(false);
    // Properly signed, but by somebody else.
    dns['s1._domainkey.mailer.example'] = dns['s1._domainkey.email.zara.com']!;
    expect(await signedBySender(await signed(UNSIGNED, 'mailer.example'), 'email.zara.com', resolver)).toBe(false);
    // The key cannot be looked up.
    expect(await signedBySender(genuine, 'email.zara.com', async () => Promise.reject(new Error('no DNS')))).toBe(false);
  });

  it('says why an email is not proven, and tells a failed check from a failed email', async () => {
    const genuine = await signed(UNSIGNED);
    expect(await proofOfSender(genuine, 'email.zara.com', resolver)).toBe(true);
    expect(await proofOfSender(UNSIGNED, 'email.zara.com', resolver)).toEqual({ why: 'it carries no valid signature', retry: false });
    expect(await proofOfSender(genuine.replace('hasta 50%"', 'hasta 90%"'), 'email.zara.com', resolver)).toEqual({
      why: 'the signature of the sender’s domain does not hold (body hash did not verify)',
      retry: false,
    });
    // A shop that sends through a mailing company: the company's name is what a person needs to see.
    dns['s1._domainkey.mailer.example'] = dns['s1._domainkey.email.zara.com']!;
    expect(await proofOfSender(await signed(UNSIGNED, 'bounce.mailer.example'), 'email.zara.com', async (name, type) =>
      resolver(name.replace('bounce.', ''), type),
    )).toEqual({ why: 'it is signed by mailer.example and not by the sender’s domain', retry: false });
    // The DNS did not answer: nothing is known about the email yet.
    expect(await proofOfSender(genuine, 'email.zara.com', async () => Promise.reject(new Error('no DNS')))).toEqual({
      why: 'the key for its signature could not be fetched',
      retry: true,
    });
    const email = await parseEmail(UNSIGNED, now, { resolver });
    expect(email).toMatchObject({ authenticated: false, unproven: { retry: false } });
  });

  it('judges a signature as of the email’s arrival, so one that has run out since still counts', async () => {
    // Some shops sign for a few days only. This one ran out a day after it was sent.
    const shortLived = await signed(UNSIGNED, 'email.zara.com', later(1));
    const arrived = new Date(now.getTime() + 60_000);
    const muchLater = later(30);
    expect(await proofOfSender(shortLived, 'email.zara.com', resolver, arrived)).toBe(true);
    expect(await proofOfSender(shortLived, 'email.zara.com', resolver, muchLater)).toEqual({
      why: 'the signature of the sender’s domain does not hold (expired)',
      retry: false,
    });
    expect((await parseEmail(shortLived, arrived, { resolver })).authenticated).toBe(true);
    // What the email was changed into after signing is named too.
    expect(await proofOfSender(shortLived.replace('hasta 50%"', 'hasta 90%"'), 'email.zara.com', resolver, arrived)).toEqual({
      why: 'the signature of the sender’s domain does not hold (body hash did not verify)',
      retry: false,
    });
  });

  it('reads the country from the end of the address', () => {
    expect(countryOfRecipients(['news-es@example.com'])).toBe('ES');
    expect(countryOfRecipients(['news+fr@example.com'])).toBe('FR');
    expect(countryOfRecipients(['someone@example.com', 'news.uk@example.com'])).toBe('GB');
    expect(countryOfRecipients(['news@example.com'])).toBeNull();
    expect(countryOfRecipients(['news-promo@example.com'])).toBeNull();
    expect(countryOfRecipients(['hello@example.com'])).toBeNull();
  });

  it('finds the shop from the sender’s domain, or from a domain noted for it', () => {
    expect(shopOfSender('news@email.zara.com', spain)?.id).toBe('zara-es');
    expect(shopOfSender('hello@unknown-shop.example', spain)).toBeUndefined();
    expect(shopOfSender('zara@mail.inditex.example', spain, { 'zara-es': { newsletterSenders: ['inditex.example'] } })?.id).toBe('zara-es');
  });

  it('knows a brand that sends from its own top-level domain, and does not guess one', () => {
    expect(shopOfSender('news@email.mango', spain)?.id).toBe('mango-es');
    expect(shopOfSender('news@other.mango', spain)).toBeUndefined();
    expect(shopOfSender('news@email.zara', spain)).toBeUndefined();
  });

  it('knows a brand that sends from a domain of another name, and a country domain with two endings', () => {
    expect(shopOfSender('info@communication.sephora-info.com', spain)?.id).toBe('sephora-es');
    expect(shopOfSender('info@sephora-info.com.example', spain)).toBeUndefined();
    expect(shopOfSender('info@service-mail.zalando.co.uk', shopsForCountry('GB'))?.id).toBe('zalando-gb');
  });

  it('reads saved .eml files from a folder', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'whensale-mail-'));
    await writeFile(path.join(folder, 'one.eml'), await signed(UNSIGNED));
    await writeFile(path.join(folder, 'notes.txt'), 'not an email');
    const inbox = new FolderMailbox(folder, { resolver });
    const emails = await inbox.receivedSince(new Date('2026-12-20T00:00:00Z'));
    expect(emails.map((email) => [email.id, email.authenticated])).toEqual([['<abc123@email.zara.com>', true]]);
    expect(await inbox.receivedSince(new Date('2026-12-23T00:00:00Z'))).toEqual([]);
  });
});

describe('newsletters in the unattended run', () => {
  // The shop's website turns the crawler away, as Zara's did in the first real run.
  const blocked = () => new FakeFetcher({ 'https://zara.com/es': { status: 403 } });
  const reader = () =>
    new FakeExtractor((request) =>
      request.medium === 'newsletter'
        ? [extracted({ discountValue: 50, upTo: true, endsOn: '2026-12-27', evidence: 'Rebajas hasta 50% hasta el 27 de diciembre' })]
        : [],
    );
  const run = (overrides: Partial<Parameters<typeof runCountry>[0]> = {}) =>
    runCountry({ country: 'ES', now, shops: [zara], state: emptyState('ES'), fetcher: blocked(), ...overrides });

  it('publishes what a blocked shop announced by email, linked to the shop and not to the email', async () => {
    const extractor = reader();
    const first = await run({ extractor, mailbox: new FakeMailbox([newsletter()]) });
    expect(first.report).toMatchObject({ emailsRead: 1, emailsSkipped: 0, published: 1, aiCalls: 2 });
    expect(extractor.calls[0]).toMatchObject({ medium: 'newsletter', today: '2026-12-22', url: 'https://zara.com/es' });
    expect(first.feed.promotions[0]).toMatchObject({
      shopId: 'zara-es',
      discount: { kind: 'percent', value: 50, upTo: true },
      endsAt: '2026-12-27T22:59:59.000Z',
      url: 'https://zara.com/es',
      sources: [{ kind: 'newsletter', url: 'https://zara.com/es', seenAt: '2026-12-22T08:00:00.000Z' }],
    });

    // The same email is not paid for twice.
    const second = await run({ extractor, mailbox: new FakeMailbox([newsletter()]), state: first.state, now: later(0.5) });
    expect(second.report).toMatchObject({ emailsRead: 0, aiCalls: 0 });
    expect(second.feed.promotions).toHaveLength(1);
  });

  it('never reads an email that is not confirmed as genuine, or that no shop matches', async () => {
    const extractor = reader();
    const mailbox = new FakeMailbox([
      newsletter({ id: 'spoof', authenticated: false }),
      newsletter({ id: 'stranger', from: 'win@prizes.example' }),
      newsletter({ id: 'untagged', to: ['hello@example.com'] }),
    ]);
    const { report, feed } = await run({ extractor, mailbox });
    expect(report).toMatchObject({ emailsRead: 0, emailsSkipped: 3, aiCalls: 0 });
    expect(feed.promotions).toEqual([]);
  });

  it('gives the reason for a shop’s email that is not proven, and looks again when the check itself failed', async () => {
    const lines: string[] = [];
    const extractor = reader();
    const forged = newsletter({ id: 'forged', authenticated: false, unproven: { why: 'it carries no valid signature', retry: false } });
    const unchecked = newsletter({
      id: 'unchecked',
      authenticated: false,
      unproven: { why: 'the key for its signature could not be fetched', retry: true },
    });
    const first = await run({ extractor, mailbox: new FakeMailbox([forged, unchecked]), log: (line) => lines.push(line) });
    expect(first.report).toMatchObject({ emailsFound: 2, emailsRead: 0, emailsSkipped: 2, aiCalls: 0 });
    expect(lines).toContain('newsletters: left 1 email(s) unread (not proven to come from zara-es: it carries no valid signature)');
    expect(lines).toContain(
      'newsletters: left 1 email(s) unread (not proven to come from zara-es: the key for its signature could not be fetched)',
    );

    // An hour later the key can be fetched. The forged email stays dealt with, the other one is read.
    const second = await run({
      extractor,
      mailbox: new FakeMailbox([forged, newsletter({ id: 'unchecked' })]),
      state: first.state,
      now: later(1 / 24),
    });
    expect(second.report).toMatchObject({ emailsFound: 2, emailsRead: 1, emailsSkipped: 0 });
  });

  it('names a newsletter it read by its day, never by its subject', async () => {
    const lines: string[] = [];
    const mailbox = new FakeMailbox([newsletter({ subject: 'Hola Maria, tus rebajas' })]);
    const { report } = await run({ extractor: reader(), mailbox, log: (line) => lines.push(line) });
    expect(report.emailsRead).toBe(1);
    expect(lines).toContain('zara-es: read a newsletter of 2026-12-22, 1 promotion(s)');
    expect(lines.join('\n')).not.toContain('Maria');
  });

  it('keeps and logs nothing that could identify an email it did not read', async () => {
    const lines: string[] = [];
    const mailbox = new FakeMailbox([
      newsletter({ id: '<private-1@friend.example>', from: 'friend@friend.example', subject: 'Dinner on Friday?', to: ['hello@example.com'] }),
      newsletter({ id: '<private-2@bank.example>', from: 'alerts@bank.example', subject: 'Your statement' }),
    ]);
    const { state, report } = await run({ extractor: reader(), mailbox, log: (line) => lines.push(line) });
    expect(report.emailsSkipped).toBe(2);
    const kept = JSON.stringify(state) + lines.join('\n');
    for (const secret of ['friend.example', 'bank.example', 'Dinner', 'statement', 'private-']) expect(kept).not.toContain(secret);
    expect(lines).toContain('newsletters: left 1 email(s) unread (sender is not a shop in the directory)');
  });

  it('leaves another country’s emails to that country’s run', async () => {
    const extractor = reader();
    const { report, state } = await run({ extractor, mailbox: new FakeMailbox([newsletter({ to: ['news-fr@example.com'] })]) });
    expect(report).toMatchObject({ emailsRead: 0, emailsSkipped: 0 });
    expect(state.emails).toEqual({});
  });

  it('does not read emails that are more than three days old', async () => {
    const extractor = reader();
    const { report } = await run({ extractor, mailbox: new FakeMailbox([newsletter({ receivedAt: '2026-12-18T08:00:00.000Z' })]) });
    expect(report.emailsRead).toBe(0);
    expect(extractor.calls).toHaveLength(0);
  });

  it('shows an offer with no end date for a week after its last email', async () => {
    const extractor = new FakeExtractor((request) =>
      request.medium === 'newsletter' ? [extracted({ discountValue: 20, evidence: '20% en todo' })] : [],
    );
    const mailbox = new FakeMailbox([newsletter({ html: '<h1>20% en todo</h1>' })]);
    const first = await run({ extractor, mailbox });
    expect(first.feed.promotions).toHaveLength(1);
    const afterSix = await run({ extractor, mailbox, state: first.state, now: later(6) });
    expect(afterSix.feed.promotions).toHaveLength(1);
    const afterEight = await run({ extractor, mailbox, state: afterSix.state, now: later(8) });
    expect(afterEight.feed.promotions).toEqual([]);
    expect(afterEight.report.expired).toBe(1);
  });

  it('tries an email again on the next run when the reading failed', async () => {
    let fail = true;
    const extractor = new FakeExtractor(() => {
      if (fail) throw new Error('overloaded');
      return [extracted({ discountValue: 50, upTo: true, evidence: 'Rebajas hasta 50%' })];
    });
    const mailbox = new FakeMailbox([newsletter()]);
    const first = await run({ extractor, mailbox });
    expect(first.report).toMatchObject({ emailsRead: 0, sourceFailures: 2 });
    fail = false;
    const second = await run({ extractor, mailbox, state: first.state, now: later(0.1) });
    expect(second.report.emailsRead).toBe(1);
  });
});

describe('an inbox that cannot be opened', () => {
  const account = { user: 'someone@example.com', password: 'abcd-efgh-ijkl-mnop' };

  it('says the sign-in was refused, without the account', () => {
    const error = Object.assign(new Error('Command failed'), { authenticationFailed: true, serverResponseCode: 'AUTHENTICATIONFAILED' });
    expect(describeFailure(error, account, 'Newsletters')).toBe('the mail server refused the sign-in (AUTHENTICATIONFAILED)');
  });

  it('says which folder is missing', () => {
    const error = Object.assign(new Error('Command failed'), { mailboxMissing: true });
    expect(describeFailure(error, account, 'Newsletters')).toBe('the folder "Newsletters" does not exist');
  });

  it('removes the account name and the password from anything the server answered', () => {
    const error = Object.assign(new Error('Command failed'), {
      code: 'NoConnection',
      responseText: 'LOGIN someone@example.com abcd-efgh-ijkl-mnop rejected for someone',
    });
    const said = describeFailure(error, account, 'Newsletters');
    expect(said).toBe('NoConnection: Command failed: LOGIN *** *** rejected for ***');
  });
});
