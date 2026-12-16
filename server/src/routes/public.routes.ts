import { Router } from 'express';
import { prisma } from '../db.js';
import { badRequest, notFound } from '../errors.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { optionalAuth } from '../middleware/auth.js';
import { validate, params, query } from '../middleware/validate.js';
import {
  guestAppointmentSchema,
  idParamSchema,
  slotsQuerySchema,
} from '../validation/schemas.js';
import { availableDays, getFreeSlots } from '../services/slots.service.js';
import {
  assertFutureSlot,
  createAppointment,
} from '../services/appointments.service.js';

export const publicRouter = Router();

publicRouter.get(
  '/services',
  asyncHandler(async (_req, res) => {
    const services = await prisma.service.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    res.json({ services });
  }),
);

publicRouter.get(
  '/masters',
  asyncHandler(async (_req, res) => {
    const masters = await prisma.master.findMany({
      where: { isActive: true },
      include: { services: { include: { service: true } } },
      orderBy: { name: 'asc' },
    });

    res.json({
      masters: masters.map((master) => ({
        id: master.id,
        name: master.name,
        phone: master.phone,
        bio: master.bio,
        services: master.services
          .map((ms) => ms.service)
          .filter(Boolean)
          .map((service) => ({
            id: service.id,
            name: service.name,
            priceCents: service.priceCents,
            durationMin: service.durationMin,
          })),
      })),
    });
  }),
);

// Working days of a master inside the booking horizon.
publicRouter.get(
  '/masters/:id/days',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const master = await prisma.master.findUnique({
      where: { id },
      include: { hours: true },
    });
    if (!master || !master.isActive) throw notFound('Master not found');

    res.json({ days: availableDays(master.hours, new Date()) });
  }),
);

publicRouter.get(
  '/masters/:id/slots',
  validate({ params: idParamSchema, query: slotsQuerySchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const { date, serviceId } = query<{ date: string; serviceId: number }>(req);

    let slots;
    try {
      slots = await getFreeSlots(id, serviceId, date);
    } catch (err) {
      if (err instanceof Error && /Invalid (date|calendar)/.test(err.message)) {
        throw badRequest(err.message);
      }
      throw err;
    }

    res.json({ masterId: id, serviceId, date, slots });
  }),
);

// Guest booking: creates (or reuses) a CLIENT account and the appointment.
publicRouter.post(
  '/appointments',
  optionalAuth,
  validate({ body: guestAppointmentSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      masterId: number;
      serviceId: number;
      startsAt: Date;
      name: string;
      phone: string;
      email: string;
      petName: string;
      petBreed?: string;
      petBirthYear?: number;
      comment?: string;
    };

    assertFutureSlot(body.startsAt);

    // An authenticated client books for themselves.
    let userId = req.user?.id ?? null;

    if (!userId) {
      const existing = await prisma.user.findUnique({ where: { email: body.email } });
      if (existing) {
        if (existing.isBlocked) throw badRequest('Account is blocked');
        userId = existing.id;
      } else {
        // Guest contact data is stored so the salon can reach the client,
        // but the account has no usable password until the client resets it.
        const user = await prisma.user.create({
          data: {
            email: body.email,
            passwordHash: '',
            name: body.name,
            phone: body.phone,
            role: 'CLIENT',
          },
        });
        userId = user.id;

        await prisma.pet.create({
          data: {
            userId: user.id,
            name: body.petName,
            breed: body.petBreed ?? null,
            birthYear: body.petBirthYear ?? null,
          },
        });
      }
    }

    const appointment = await createAppointment({
      masterId: body.masterId,
      serviceId: body.serviceId,
      startsAt: body.startsAt,
      userId,
      petName: body.petName,
      comment: body.comment ?? null,
    });

    res.status(201).json({ appointment });
  }),
);