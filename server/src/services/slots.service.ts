import { prisma, type QueryClient } from '../db.js';
import { conflict, notFound } from '../errors.js';
import {
  addDays,
  atMinutesOfDay,
  formatDateParam,
  formatMinutes,
  minutesOfDay,
  parseDateParam,
  startOfDay,
  weekdayOf,
} from './time.js';

// Statuses that keep a slot occupied. Cancellations free the slot again.
export const OCCUPYING_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'NO_SHOW'] as const;

export const SLOT_STEP_MIN = 15;

export type WorkingHoursInput = {
  weekday: number;
  startMin: number;
  endMin: number;
};

export type Slot = {
  start: string; // HH:mm
  end: string; // HH:mm
  startsAt: string; // ISO
  endsAt: string; // ISO
};

type Interval = { startMin: number; endMin: number };

type BusyRange = { startsAt: Date; endsAt: Date };

// Two appointments overlap when one starts strictly before the other ends.
export function overlaps(a: BusyRange, start: Date, end: Date): boolean {
  return start < a.endsAt && a.startsAt < end;
}

export function hasOverlap(existing: BusyRange[], start: Date, end: Date): boolean {
  return existing.some((range) => overlaps(range, start, end));
}

// Splits a day's working intervals into free slots of `durationMin`.
export function buildSlots(
  day: Date,
  intervals: Interval[],
  busy: BusyRange[],
  durationMin: number,
  now: Date,
): Slot[] {
  const slots: Slot[] = [];

  for (const interval of intervals) {
    for (
      let startMin = interval.startMin;
      startMin + durationMin <= interval.endMin;
      startMin += SLOT_STEP_MIN
    ) {
      const startsAt = new Date(atMinutesOfDay(day, startMin));
      const endsAt = new Date(atMinutesOfDay(day, startMin + durationMin));

      if (startsAt <= now) continue; // past slots are not offered
      if (hasOverlap(busy, startsAt, endsAt)) continue;

      slots.push({
        start: formatMinutes(startMin),
        end: formatMinutes(startMin + durationMin),
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      });
    }
  }

  return slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

// How many days ahead the public API exposes slots.
export const SLOT_HORIZON_DAYS = 30;

export type AvailableDays = { date: string; weekday: number }[];

// Working days of a master within the booking horizon.
export function availableDays(hours: { weekday: number }[], now: Date, horizonDays = SLOT_HORIZON_DAYS) {
  const days: AvailableDays = [];
  const weekdays = new Set(hours.map((h) => h.weekday));

  for (let i = 0; i < horizonDays; i += 1) {
    const day = addDays(now, i);
    if (!weekdays.has(weekdayOf(day))) continue;
    days.push({ date: formatDateParam(day), weekday: weekdayOf(day) });
  }

  return days;
}

export async function getFreeSlots(
  masterId: number,
  serviceId: number,
  dateParam: string,
  db: QueryClient = prisma,
  now: Date = new Date(),
): Promise<Slot[]> {
  const master = await db.master.findUnique({
    where: { id: masterId },
    include: { hours: true, services: true },
  });
  if (!master) throw notFound('Master not found');
  if (!master.isActive) throw notFound('Master is not available');

  const service = await db.service.findUnique({ where: { id: serviceId } });
  if (!service || !service.isActive) throw notFound('Service not found');

  const servesService = master.services.some((ms) => ms.serviceId === serviceId);
  if (!servesService) throw notFound('Master does not provide this service');

  const parts = parseDateParam(dateParam);
  const day = startOfDay(parts);
  const weekday = weekdayOf(day);

  const intervals = master.hours
    .filter((h) => h.weekday === weekday)
    .map((h) => ({ startMin: h.startMin, endMin: h.endMin }))
    .filter((i) => i.endMin > i.startMin)
    .sort((a, b) => a.startMin - b.startMin);

  if (intervals.length === 0) return [];

  const dayEnd = new Date(atMinutesOfDay(day, 24 * 60));
  const busy = await db.appointment.findMany({
    where: {
      masterId,
      status: { in: [...OCCUPYING_STATUSES] },
      startsAt: { lt: dayEnd },
      endsAt: { gt: day },
    },
    select: { startsAt: true, endsAt: true },
  });

  return buildSlots(day, intervals, busy, service.durationMin, now);
}

// Throws 409 when the requested slot clashes with an existing appointment.
export async function assertSlotFree(
  masterId: number,
  startsAt: Date,
  endsAt: Date,
  db: QueryClient = prisma,
  excludeAppointmentId?: number,
): Promise<void> {
  const conflicting = await db.appointment.findMany({
    where: {
      masterId,
      status: { in: [...OCCUPYING_STATUSES] },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
    },
    select: { id: true, startsAt: true },
  });

  if (conflicting.length > 0) {
    throw conflict('This slot is already taken, please pick another time');
  }
}

// A slot must lie inside the master's working hours for that weekday.
export async function assertWithinWorkingHours(
  masterId: number,
  startsAt: Date,
  endsAt: Date,
  db: QueryClient = prisma,
): Promise<void> {
  const master = await db.master.findUnique({
    where: { id: masterId },
    include: { hours: true },
  });
  if (!master) throw notFound('Master not found');

  const weekday = weekdayOf(startsAt);
  const startMin = minutesOfDay(startsAt);
  const endMin =
    minutesOfDay(endsAt) === 0 && endsAt > startsAt ? 24 * 60 : minutesOfDay(endsAt);

  const covered = master.hours.some(
    (h) => h.weekday === weekday && h.startMin <= startMin && h.endMin >= endMin,
  );

  if (!covered) {
    throw conflict('The chosen time is outside the master working hours');
  }
}