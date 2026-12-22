import { describe, expect, it } from 'vitest';
import { reminderTime } from './reminder-time';

const now = new Date('2026-12-22T12:00:00Z');

describe('reminderTime', () => {
  it('reminds at the start of a sale that has not begun', () => {
    const at = reminderTime({ startsAt: '2026-12-25T08:00:00Z', endsAt: '2026-12-31T23:00:00Z' }, now);
    expect(at?.toISOString()).toBe('2026-12-25T08:00:00.000Z');
  });

  it('reminds a day before a live sale ends', () => {
    const at = reminderTime({ startsAt: '2026-12-18T00:00:00Z', endsAt: '2026-12-27T22:59:00Z' }, now);
    expect(at?.toISOString()).toBe('2026-12-26T22:59:00.000Z');
  });

  it('reminds an hour before the end on the last day', () => {
    const at = reminderTime({ startsAt: null, endsAt: '2026-12-22T18:00:00Z' }, now);
    expect(at?.toISOString()).toBe('2026-12-22T17:00:00.000Z');
  });

  it('has nothing to remind about in the last hour, after the end, or without an end date', () => {
    expect(reminderTime({ startsAt: null, endsAt: '2026-12-22T12:30:00Z' }, now)).toBeNull();
    expect(reminderTime({ startsAt: null, endsAt: '2026-12-21T12:00:00Z' }, now)).toBeNull();
    expect(reminderTime({ startsAt: null, endsAt: null }, now)).toBeNull();
  });
});
