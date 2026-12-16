import { Router } from 'express';
import { prisma } from '../db.js';
import { conflict, forbidden, notFound } from '../errors.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { validate, params, query } from '../middleware/validate.js';
import {
  idParamSchema,
  petSchema,
  petUpdateSchema,
  rescheduleSchema,
  slotsQuerySchema,
  updateMeSchema,
} from '../validation/schemas.js';
import {
  assertFutureSlot,
  cancelAppointment,
  listAppointments,
  rescheduleAppointment,
} from '../services/appointments.service.js';
import { getFreeSlots } from '../services/slots.service.js';

export const meRouter = Router();

// Only /me/* requires a token; the router itself is mounted on /api.
meRouter.use('/me', requireAuth);

meRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role,
        isBlocked: user.isBlocked,
        createdAt: user.createdAt.toISOString(),
      },
    });
  }),
);

meRouter.patch(
  '/me',
  validate({ body: updateMeSchema }),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: req.body,
    });
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role,
        isBlocked: user.isBlocked,
      },
    });
  }),
);

meRouter.get(
  '/me/appointments',
  asyncHandler(async (req, res) => {
    const appointments = await listAppointments({ userId: req.user!.id });
    res.json({ appointments });
  }),
);

meRouter.patch(
  '/me/appointments/:id/cancel',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const appointment = await cancelAppointment(id, {
      id: req.user!.id,
      role: req.user!.role,
    });
    res.json({ appointment });
  }),
);

meRouter.patch(
  '/me/appointments/:id/reschedule',
  validate({ params: idParamSchema, body: rescheduleSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const { startsAt } = req.body as { startsAt: Date };
    assertFutureSlot(startsAt);

    const appointment = await rescheduleAppointment(id, startsAt, prisma, {
      id: req.user!.id,
      role: req.user!.role,
    });
    res.json({ appointment });
  }),
);

// Free slots for rescheduling a specific appointment.
meRouter.get(
  '/me/appointments/:id/slots',
  validate({ params: idParamSchema, query: slotsQuerySchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const { date, serviceId } = query<{ date: string; serviceId: number }>(req);

    const existing = await prisma.appointment.findUnique({ where: { id } });
    if (!existing) throw notFound('Appointment not found');
    if (existing.userId !== req.user!.id) throw forbidden('This appointment belongs to another user');

    const slots = await getFreeSlots(existing.masterId, existing.serviceId, date);
    res.json({
      masterId: existing.masterId,
      serviceId: existing.serviceId,
      date,
      slots,
    });
  }),
);

meRouter.get(
  '/me/pets',
  asyncHandler(async (req, res) => {
    const pets = await prisma.pet.findMany({
      where: { userId: req.user!.id },
      orderBy: { name: 'asc' },
    });
    res.json({ pets });
  }),
);

meRouter.post(
  '/me/pets',
  validate({ body: petSchema }),
  asyncHandler(async (req, res) => {
    const pet = await prisma.pet.create({
      data: { ...req.body, userId: req.user!.id },
    });
    res.status(201).json({ pet });
  }),
);

meRouter.patch(
  '/me/pets/:id',
  validate({ params: idParamSchema, body: petUpdateSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const existing = await prisma.pet.findUnique({ where: { id } });
    if (!existing) throw notFound('Pet not found');
    if (existing.userId !== req.user!.id) throw forbidden('This pet belongs to another user');

    const pet = await prisma.pet.update({ where: { id }, data: req.body });
    res.json({ pet });
  }),
);

meRouter.delete(
  '/me/pets/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const existing = await prisma.pet.findUnique({ where: { id } });
    if (!existing) throw notFound('Pet not found');
    if (existing.userId !== req.user!.id) throw forbidden('This pet belongs to another user');

    await prisma.pet.delete({ where: { id } });
    res.status(204).end();
  }),
);