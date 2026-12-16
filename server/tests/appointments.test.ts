import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { prisma } from '../src/db.js';
import {
  assertSlotFree,
  assertWithinWorkingHours,
  getFreeSlots,
} from '../src/services/slots.service.js';
import { createAppointment, rescheduleAppointment } from '../src/services/appointments.service.js';
import { AppError } from '../src/errors.js';

// Integration tests run against the isolated test database (DATABASE_URL_TEST).
const testDb = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL_TEST } },
});

// The working grid below is set up for Mondays, so all fixtures use Mondays.
const WORK_WEEKDAY = 1;

function mondayAt(hour: number, minute = 0, weeksAhead = 1): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  while (date.getDay() !== WORK_WEEKDAY) date.setDate(date.getDate() + 1);
  date.setDate(date.getDate() + 7 * weeksAhead);
  date.setHours(hour, minute, 0, 0);
  return date;
}

function dateParamOf(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function resetDatabase(): Promise<void> {
  await testDb.$transaction([
    testDb.appointment.deleteMany(),
    testDb.workingHours.deleteMany(),
    testDb.masterService.deleteMany(),
    testDb.pet.deleteMany(),
    testDb.service.deleteMany(),
    testDb.master.deleteMany(),
    testDb.user.deleteMany(),
  ]);
}

let masterId: number;
let serviceId: number;

beforeAll(async () => {
  await testDb.$connect();
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
  await testDb.$disconnect();
});

beforeEach(async () => {
  await resetDatabase();

  const service = await testDb.service.create({
    data: { name: 'Express grooming', priceCents: 350000, durationMin: 60, isActive: true },
  });
  serviceId = service.id;

  const master = await testDb.master.create({ data: { name: 'Alice', isActive: true } });
  masterId = master.id;

  // 10:00-14:00 and 15:00-19:00 on Mondays
  await testDb.workingHours.createMany({
    data: [
      { masterId, weekday: WORK_WEEKDAY, startMin: 600, endMin: 840 },
      { masterId, weekday: WORK_WEEKDAY, startMin: 900, endMin: 1140 },
    ],
  });

  await testDb.masterService.create({ data: { masterId, serviceId } });
});

async function bookAt(hour: number, minute = 0, weeksAhead = 1): Promise<void> {
  const startsAt = mondayAt(hour, minute, weeksAhead);
  await testDb.appointment.create({
    data: {
      masterId,
      serviceId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 60 * 60_000),
      status: 'CONFIRMED',
    },
  });
}

describe('getFreeSlots', () => {
  it('lists free slots for a working day', async () => {
    const day = mondayAt(10);
    const slots = await getFreeSlots(masterId, serviceId, dateParamOf(day), testDb);

    // 10:00-14:00 and 15:00-19:00, a 60-minute service starts every 15 minutes
    expect(slots).toHaveLength(26);
    expect(slots[0]?.start).toBe('10:00');
    expect(slots.at(-1)?.start).toBe('18:00');
  });

  it('hides a slot taken by an existing appointment', async () => {
    await bookAt(11);

    const slots = await getFreeSlots(masterId, serviceId, dateParamOf(mondayAt(11)), testDb);

    expect(slots.map((slot) => slot.start)).not.toContain('11:00');
    expect(slots.map((slot) => slot.start)).toContain('10:00');
  });

  it('frees the slot again when the appointment is cancelled', async () => {
    await bookAt(11);
    await testDb.appointment.updateMany({
      where: { masterId, startsAt: mondayAt(11) },
      data: { status: 'CANCELLED' },
    });

    const slots = await getFreeSlots(masterId, serviceId, dateParamOf(mondayAt(11)), testDb);
    expect(slots.map((slot) => slot.start)).toContain('11:00');
  });

  it('returns nothing on a day outside the working grid', async () => {
    const tuesday = mondayAt(10);
    tuesday.setDate(tuesday.getDate() + 1);

    const slots = await getFreeSlots(masterId, serviceId, dateParamOf(tuesday), testDb);
    expect(slots).toHaveLength(0);
  });

  it('rejects a service the master does not provide', async () => {
    const other = await testDb.service.create({
      data: { name: 'Spa', priceCents: 100000, durationMin: 30 },
    });

    await expect(
      getFreeSlots(masterId, other.id, dateParamOf(mondayAt(10)), testDb),
    ).rejects.toThrow('Master does not provide this service');
  });
});

describe('assertSlotFree', () => {
  it('throws 409 on an overlapping slot', async () => {
    await bookAt(11);

    const error = await assertSlotFree(
      masterId,
      mondayAt(11, 30),
      mondayAt(12, 30),
      testDb,
    ).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(409);
  });

  it('allows a neighbouring slot', async () => {
    await bookAt(11);

    await expect(
      assertSlotFree(masterId, mondayAt(10), mondayAt(11), testDb),
    ).resolves.toBeUndefined();
  });
});

describe('createAppointment', () => {
  it('creates an appointment and computes endsAt from the service duration', async () => {
    const appointment = await createAppointment(
      { masterId, serviceId, startsAt: mondayAt(10), petName: 'Rex' },
      testDb,
    );

    expect(appointment.petName).toBe('Rex');
    expect(new Date(appointment.endsAt).getTime() - new Date(appointment.startsAt).getTime()).toBe(
      60 * 60_000,
    );
  });

  it('rejects a slot that overlaps an existing appointment with 409', async () => {
    await bookAt(11);

    const error = await createAppointment(
      { masterId, serviceId, startsAt: mondayAt(11, 30) },
      testDb,
    ).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(409);
  });

  it('rejects a time outside the working grid', async () => {
    // The 14:00-15:00 break is not part of the grid
    const error = await createAppointment(
      { masterId, serviceId, startsAt: mondayAt(14, 30) },
      testDb,
    ).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(409);
  });
});

describe('assertWithinWorkingHours', () => {
  it('accepts a slot inside a working interval', async () => {
    await expect(
      assertWithinWorkingHours(masterId, mondayAt(10), mondayAt(11), testDb),
    ).resolves.toBeUndefined();
  });

  it('rejects a slot straddling two intervals', async () => {
    const error = await assertWithinWorkingHours(
      masterId,
      mondayAt(13, 30),
      mondayAt(15, 30),
      testDb,
    ).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(409);
  });
});

describe('rescheduleAppointment', () => {
  it('moves an appointment to a free slot', async () => {
    const created = await createAppointment(
      { masterId, serviceId, startsAt: mondayAt(10, 0, 2) },
      testDb,
    );

    const moved = await rescheduleAppointment(created.id, mondayAt(12, 0, 2), testDb);
    expect(new Date(moved.startsAt).getHours()).toBe(12);
  });

  it('refuses to move onto a busy slot', async () => {
    const created = await createAppointment(
      { masterId, serviceId, startsAt: mondayAt(10, 0, 2) },
      testDb,
    );

    await bookAt(12, 0, 2);

    const error = await rescheduleAppointment(created.id, mondayAt(12, 30, 2), testDb).catch(
      (err: unknown) => err,
    );

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(409);
  });

  it('lets the owner reschedule their own appointment', async () => {
    const user = await testDb.user.create({
      data: { email: 'owner@example.com', passwordHash: 'x', name: 'Owner', phone: '+10000000000' },
    });

    const created = await createAppointment(
      { masterId, serviceId, startsAt: mondayAt(10, 0, 2), userId: user.id },
      testDb,
    );

    const moved = await rescheduleAppointment(created.id, mondayAt(11, 0, 2), testDb, {
      id: user.id,
      role: 'CLIENT',
    });
    expect(new Date(moved.startsAt).getHours()).toBe(11);
  });

  it('forbids rescheduling someone else’s appointment', async () => {
    const created = await createAppointment(
      { masterId, serviceId, startsAt: mondayAt(10, 0, 2) },
      testDb,
    );

    const error = await rescheduleAppointment(created.id, mondayAt(11, 0, 2), testDb, {
      id: 999999,
      role: 'CLIENT',
    }).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(403);
  });
});