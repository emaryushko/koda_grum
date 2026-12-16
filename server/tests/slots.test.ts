import { describe, expect, it } from 'vitest';
import {
  SLOT_STEP_MIN,
  availableDays,
  buildSlots,
  hasOverlap,
} from '../src/services/slots.service.js';

// A fixed reference day: Wednesday, 10:00 -> 16:00 working hours.
const day = new Date(2026, 2, 11, 0, 0, 0, 0);
const now = new Date(2026, 2, 11, 8, 0, 0, 0); // 08:00, before the day starts

const at = (hh: number, mm = 0) =>
  new Date(2026, 2, 11, hh, mm, 0, 0);

describe('buildSlots', () => {
  it('returns a slot every 15 minutes inside a single working interval', () => {
    const slots = buildSlots(day, [{ startMin: 600, endMin: 660 }], [], 30, now);

    expect(slots).toHaveLength(3);
    expect(slots[0]?.start).toBe('10:00');
    expect(slots[0]?.end).toBe('10:30');
    expect(slots[1]?.start).toBe('10:15');
    expect(slots[1]?.end).toBe('10:45');
    expect(slots[2]?.start).toBe('10:30');
    expect(slots[2]?.end).toBe('11:00');
  });

  it('does not produce a slot that runs past the end of the interval', () => {
    const slots = buildSlots(day, [{ startMin: 600, endMin: 630 }], [], 60, now);
    expect(slots).toHaveLength(0);
  });

  it('skips slots that overlap a busy appointment', () => {
    const slots = buildSlots(
      day,
      [{ startMin: 600, endMin: 780 }], // 10:00-13:00
      [{ startsAt: at(11), endsAt: at(12) }],
      60,
      now,
    );

    const starts = slots.map((slot) => slot.start);
    expect(starts).toEqual(['10:00', '12:00']);
  });

  it('handles several working intervals in one day', () => {
    const slots = buildSlots(
      day,
      [
        { startMin: 600, endMin: 840 }, // 10:00-14:00
        { startMin: 900, endMin: 1140 }, // 15:00-19:00
      ],
      [],
      60,
      now,
    );

    const starts = slots.map((slot) => slot.start);
    expect(starts).toContain('13:00');
    expect(starts).not.toContain('14:00');
    expect(starts).toContain('15:00');
    expect(starts).toContain('18:00');
    expect(starts).not.toContain('19:00');
  });

  it('never returns a slot that already started', () => {
    const slots = buildSlots(day, [{ startMin: 600, endMin: 720 }], [], 30, at(10, 30));

    const starts = slots.map((slot) => slot.start);
    expect(starts).not.toContain('10:00');
    expect(starts).not.toContain('10:15');
    // A slot starting exactly at "now" is no longer offered.
    expect(starts).not.toContain('10:30');
    expect(starts).toContain('10:45');
  });

  it('sorts slots chronologically across intervals', () => {
    const slots = buildSlots(
      day,
      [
        { startMin: 900, endMin: 960 }, // 15:00-16:00
        { startMin: 600, endMin: 660 }, // 10:00-11:00
      ],
      [],
      30,
      now,
    );

    expect(slots.map((slot) => slot.start)).toEqual([
      '10:00',
      '10:15',
      '10:30',
      '15:00',
      '15:15',
      '15:30',
    ]);
  });

  it('uses a 15 minute step by default', () => {
    expect(SLOT_STEP_MIN).toBe(15);
    const slots = buildSlots(day, [{ startMin: 600, endMin: 645 }], [], 15, now);
    expect(slots.map((slot) => slot.start)).toEqual(['10:00', '10:15', '10:30']);
  });
});

describe('hasOverlap', () => {
  const busy = [{ startsAt: at(11), endsAt: at(12) }];

  it('detects a slot fully inside a busy range', () => {
    expect(hasOverlap(busy, at(11, 15), at(11, 45))).toBe(true);
  });

  it('detects a slot starting before and ending inside a busy range', () => {
    expect(hasOverlap(busy, at(10, 30), at(11, 30))).toBe(true);
  });

  it('detects a slot starting inside and ending after a busy range', () => {
    expect(hasOverlap(busy, at(11, 30), at(12, 30))).toBe(true);
  });

  it('detects a slot that fully covers a busy range', () => {
    expect(hasOverlap(busy, at(10), at(13))).toBe(true);
  });

  it('allows back-to-back appointments', () => {
    expect(hasOverlap(busy, at(10), at(11))).toBe(false);
    expect(hasOverlap(busy, at(12), at(13))).toBe(false);
  });

  it('allows a slot far away from busy ranges', () => {
    expect(hasOverlap(busy, at(14), at(15))).toBe(false);
  });
});

describe('availableDays', () => {
  it('lists only weekdays the master works, starting today', () => {
    // Wednesday only
    const days = availableDays([{ weekday: 3 }], day, 14);

    expect(days[0]?.date).toBe('2026-03-11');
    expect(days.every((entry) => entry.weekday === 3)).toBe(true);
    expect(days).toHaveLength(2); // 11 and 18 March, 25 falls outside the horizon
  });

  it('returns an empty list when the master has no working hours', () => {
    expect(availableDays([], day, 30)).toHaveLength(0);
  });
});