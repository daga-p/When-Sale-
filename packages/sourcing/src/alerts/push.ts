/** One notification, in the shape Expo's push service takes. */
export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: { url: string };
  sound: 'default';
  /** Seconds the notification is worth delivering for, if the phone is off. */
  ttl: number;
}

export interface PushTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

export interface PushReceipt {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/** The service that carries a notification to a phone. */
export interface PushService {
  /** One ticket per message, in the same order. Throws when the service could not be reached. */
  send(messages: readonly PushMessage[]): Promise<PushTicket[]>;
  /** What became of earlier notifications, by ticket id. Ids the service no longer knows are left out. */
  receipts(ids: readonly string[]): Promise<Record<string, PushReceipt>>;
}

const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
/** Expo takes at most this many messages in one request, and this many ids. */
const MOST_MESSAGES = 100;
const MOST_IDS = 1000;

export interface ExpoPushOptions {
  /** Only needed when "enhanced push security" is switched on for the Expo project. */
  accessToken?: string;
  fetch?: typeof fetch;
  /** Waits between tries, in milliseconds. One more try than waits. */
  waits?: readonly number[];
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Expo's push service, which hands notifications on to Apple. */
export function expoPush(options: ExpoPushOptions = {}): PushService {
  const call = options.fetch ?? fetch;
  const waits = options.waits ?? [2_000, 8_000];

  async function post(url: string, body: unknown): Promise<unknown> {
    let failure: Error = new Error('The push service was not reached.');
    for (let attempt = 0; attempt <= waits.length; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, waits[attempt - 1]));
      try {
        const response = await call(url, {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            ...(options.accessToken ? { authorization: `Bearer ${options.accessToken}` } : {}),
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(20_000),
        });
        if (response.ok) return ((await response.json()) as { data?: unknown }).data;
        failure = new Error(`The push service answered ${response.status}.`);
        // Too many requests or a fault on their side may pass. Anything else will not.
        if (response.status !== 429 && response.status < 500) throw failure;
      } catch (error) {
        if (error === failure) throw failure;
        failure = error instanceof Error ? error : new Error(String(error));
      }
    }
    throw failure;
  }

  return {
    async send(messages) {
      const tickets: PushTicket[] = [];
      for (const batch of chunks(messages, MOST_MESSAGES)) {
        const data = await post(SEND_URL, batch);
        if (!Array.isArray(data) || data.length !== batch.length)
          throw new Error('The push service gave an answer that could not be read.');
        tickets.push(...(data as PushTicket[]));
      }
      return tickets;
    },
    async receipts(ids) {
      const found: Record<string, PushReceipt> = {};
      for (const batch of chunks(ids, MOST_IDS)) {
        const data = await post(RECEIPTS_URL, { ids: batch });
        if (typeof data === 'object' && data !== null) Object.assign(found, data);
      }
      return found;
    },
  };
}
