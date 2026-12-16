import type { AppointmentStatus } from '@prisma/client';
import { prisma, type Db, type QueryClient } from '../db.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import {
  assertSlotFree,
  assertWithinWorkingHours,
  getFreeSlots,
} from './slots.service.js';

export type CreateAppointmentInput = {
  masterId: number;
  serviceId: number;
  startsAt: Date;
  userId?: number | null;
  petName?: string | null;
  comment?: string | null;
};

const appointmentInclude = {
  master: { select: { id: true, name: true, phone: true } },
  service: { select: { id: true, name: true, priceCents: true, durationMin: true } },
  user: { select: { id: true, name: true, email: true, phone: true } },
} as const;

export function serializeAppointment(appointment: {
  id: number;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  petName: string | null;
  comment: string | null;
  createdAt: Date;
  master: { id: number; name: string; phone: string | null };
  service: { id: number; name: string; priceCents: number; durationMin: number };
  user: { id: number; name: string; email: string; phone: string } | null;
}) {
  return {
    id: appointment.id,
    startsAt: appointment.startsAt.toISOString(),
    endsAt: appointment.endsAt.toISOString(),
    status: appointment.status,
    petName: appointment.petName,
    comment: appointment.comment,
    createdAt: appointment.createdAt.toISOString(),
    master: appointment.master,
    service: appointment.service,
    user: appointment.user,
  };
}

// Creates an appointment inside a transaction that re-checks slot availability.
export async function createAppointment(
  input: CreateAppointmentInput,
  db: Db = prisma,
): Promise<ReturnType<typeof serializeAppointment>> {
  const service = await db.service.findUnique({ where: { id: input.serviceId } });
  if (!service || !service.isActive) throw notFound('Service not found');

  const startsAt = input.startsAt;
  const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);

  return db.$transaction(async (tx) => {
    await assertWithinWorkingHours(input.masterId, startsAt, endsAt, tx);
    await assertSlotFree(input.masterId, startsAt, endsAt, tx);

    const created = await tx.appointment.create({
      data: {
        userId: input.userId ?? null,
        petName: input.petName ?? null,
        comment: input.comment ?? null,
        masterId: input.masterId,
        serviceId: input.serviceId,
        startsAt,
        endsAt,
      },
      include: appointmentInclude,
    });

    return serializeAppointment(created);
  });
}

// Reschedules an appointment, keeping all other fields untouched.
export async function rescheduleAppointment(
  appointmentId: number,
  startsAt: Date,
  db: Db = prisma,
  actor?: { id: number; role: 'CLIENT' | 'ADMIN' },
): Promise<ReturnType<typeof serializeAppointment>> {
  return db.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({ where: { id: appointmentId } });
    if (!existing) throw notFound('Appointment not found');

    if (actor && actor.role !== 'ADMIN') {
      if (existing.userId !== actor.id) throw forbidden('This appointment belongs to another user');
      if (existing.status === 'CANCELLED') throw conflict('A cancelled appointment cannot be rescheduled');
      if (existing.status === 'COMPLETED') throw conflict('A completed appointment cannot be rescheduled');
      if (existing.startsAt.getTime() <= Date.now()) {
        throw conflict('An appointment in the past cannot be rescheduled');
      }
    }

    const service = await tx.service.findUnique({ where: { id: existing.serviceId } });
    if (!service) throw notFound('Service not found');

    const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);

    await assertWithinWorkingHours(existing.masterId, startsAt, endsAt, tx);
    await assertSlotFree(existing.masterId, startsAt, endsAt, tx, existing.id);

    const updated = await tx.appointment.update({
      where: { id: existing.id },
      data: { startsAt, endsAt },
      include: appointmentInclude,
    });

    return serializeAppointment(updated);
  });
}

export async function cancelAppointment(
  appointmentId: number,
  actor: { id: number; role: 'CLIENT' | 'ADMIN' },
  db: QueryClient = prisma,
): Promise<ReturnType<typeof serializeAppointment>> {
  const existing = await db.appointment.findUnique({ where: { id: appointmentId } });
  if (!existing) throw notFound('Appointment not found');

  if (actor.role !== 'ADMIN' && existing.userId !== actor.id) {
    throw forbidden('This appointment belongs to another user');
  }
  if (existing.status === 'CANCELLED') throw conflict('Appointment is already cancelled');
  if (existing.status === 'COMPLETED') throw conflict('A completed appointment cannot be cancelled');

  const updated = await db.appointment.update({
    where: { id: existing.id },
    data: { status: 'CANCELLED' },
    include: appointmentInclude,
  });

  return serializeAppointment(updated);
}

export type AppointmentFilter = {
  from?: Date;
  to?: Date;
  masterId?: number;
  status?: AppointmentStatus;
  userId?: number;
};

export async function listAppointments(
  filter: AppointmentFilter,
  db: QueryClient = prisma,
): Promise<ReturnType<typeof serializeAppointment>[]> {
  const appointments = await db.appointment.findMany({
    where: {
      ...(filter.masterId ? { masterId: filter.masterId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.userId ? { userId: filter.userId } : {}),
      ...(filter.from || filter.to
        ? {
            startsAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    },
    include: appointmentInclude,
    orderBy: { startsAt: 'asc' },
  });

  return appointments.map(serializeAppointment);
}

// Slots shown to a client when rescheduling their own appointment.
export async function getRescheduleSlots(
  appointmentId: number,
  actor: { id: number; role: 'CLIENT' | 'ADMIN' },
  dateParam: string,
  db: QueryClient = prisma,
) {
  const existing = await db.appointment.findUnique({ where: { id: appointmentId } });
  if (!existing) throw notFound('Appointment not found');
  if (actor.role !== 'ADMIN' && existing.userId !== actor.id) {
    throw forbidden('This appointment belongs to another user');
  }

  const slots = await getFreeSlots(existing.masterId, existing.serviceId, dateParam, db);
  return { masterId: existing.masterId, serviceId: existing.serviceId, date: dateParam, slots };
}

export function assertFutureSlot(startsAt: Date): void {
  if (startsAt.getTime() <= Date.now()) {
    throw badRequest('The slot start time must be in the future');
  }
}