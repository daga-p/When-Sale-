import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { shopsForCountry } from '@whensale/core';
import { describe, expect, it } from 'vitest';
import { parseEmail, passedDkim } from './mail/eml';
import { FolderMailbox } from './mail/folder';
import { emptyState } from './model';
import { runCountry } from './pipeline';
import { countryOfRecipients, emailToText, shopOfSender } from './sources/newsletter';
import { FakeExtractor, FakeFetcher, FakeMailbox, extracted, newsletter } from './testing';

const now = new Date('2026-12-22T12:00:00Z');
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
const spain = shopsForCountry('ES');
const zara = spain.find((shop) => shop.id === 'zara-es')!;

const RAW = [
  'Authentication-Results: mx.example.com; dkim=pass header.i=@email.zara.com header.s=s1; spf=pass smtp.mailfrom=bounce.email.zara.com',
  'Authentication-Results: forged.example; dkim=pass header.d=sephora.es',
  'Delivered-To: deals+es@example.com',
  'From: ZARA <news@email.zara.com>',
  'To: deals+es@example.com',
  'Subject: =?UTF-8?Q?Rebajas:_hasta_50%_=F0=9F=8E=89?=',
  'Date: Tue, 22 Dec 2026 09:00:00 +0100',
  'Message-ID: <abc123@email.zara.com>',
  'MIME-Version: 1.0',
  'Content-Type: text/html; charset=utf-8',
  '',
  '<html><body><img alt="Rebajas hasta 50%" src="a.jpg"><p>Hasta el 27 de diciembre.</p>',
  '<a href="https://click.email.zara.com/track/123">Comprar</a></body></html>',
].join('\r\n');

describe('reading an email', () => {
  it('takes the sender, the tagged address, the subject and the words from a raw email', async () => {
    const email = await parseEmail(RAW, now);
    expect(email).toMatchObject({
      id: '<abc123@email.zara.com>',
      from: 'news@email.zara.com',
      to: ['deals+es@example.com'],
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
    const email = await parseEmail(RAW.replace('22 Dec 2026', '30 Dec 2026'), now);
    expect(email.receivedAt).toBe(now.toISOString());
  });

  it('trusts only the receiving server’s own word that the sender is genuine', () => {
    expect(passedDkim('mx.example.com; dkim=pass header.d=email.zara.com', 'email.zara.com')).toBe(true);
    expect(passedDkim('mx.example.com; dkim=pass header.d=zara.com', 'email.zara.com')).toBe(true);
    expect(passedDkim('mx.example.com; dkim=pass header.d=mailer.example', 'email.zara.com')).toBe(false);
    expect(passedDkim('mx.example.com; dkim=fail header.d=email.zara.com', 'email.zara.com')).toBe(false);
    expect(passedDkim(undefined, 'email.zara.com')).toBe(false);
  });

  it('ignores a pass that is not in the topmost header', async () => {
    const spoofed = RAW.replace('dkim=pass header.i=@email.zara.com', 'dkim=fail header.i=@email.zara.com').replace(
      'header.d=sephora.es',
      'header.d=email.zara.com',
    );
    expect((await parseEmail(spoofed, now)).authenticated).toBe(false);
  });

  it('reads the country from the tag in the address', () => {
    expect(countryOfRecipients(['deals+es@example.com'])).toBe('ES');
    expect(countryOfRecipients(['someone@example.com', 'deals+GB@example.com'])).toBe('GB');
    expect(countryOfRecipients(['deals@example.com'])).toBeNull();
    expect(countryOfRecipients(['deals+promo@example.com'])).toBeNull();
  });

  it('finds the shop from the sender’s domain, or from a domain noted for it', () => {
    expect(shopOfSender('news@email.zara.com', spain)?.id).toBe('zara-es');
    expect(shopOfSender('hello@unknown-shop.example', spain)).toBeUndefined();
    expect(shopOfSender('zara@mail.inditex.example', spain, { 'zara-es': { newsletterSenders: ['inditex.example'] } })?.id).toBe('zara-es');
  });

  it('reads saved .eml files from a folder', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'whensale-mail-'));
    await writeFile(path.join(folder, 'one.eml'), RAW);
    await writeFile(path.join(folder, 'notes.txt'), 'not an email');
    const emails = await new FolderMailbox(folder).receivedSince(new Date('2026-12-20T00:00:00Z'));
    expect(emails.map((email) => email.id)).toEqual(['<abc123@email.zara.com>']);
    expect(await new FolderMailbox(folder).receivedSince(new Date('2026-12-23T00:00:00Z'))).toEqual([]);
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
      newsletter({ id: 'untagged', to: ['deals@example.com'] }),
    ]);
    const { report, feed } = await run({ extractor, mailbox });
    expect(report).toMatchObject({ emailsRead: 0, emailsSkipped: 3, aiCalls: 0 });
    expect(feed.promotions).toEqual([]);
  });

  it('leaves another country’s emails to that country’s run', async () => {
    const extractor = reader();
    const { report, state } = await run({ extractor, mailbox: new FakeMailbox([newsletter({ to: ['deals+fr@example.com'] })]) });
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
