import { Router } from 'express';
import { prisma } from '../db.js';
import { badRequest, forbidden, notFound } from '../errors.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate, params, query, body as readBody } from '../middleware/validate.js';
import {
  adminAppointmentCreateSchema,
  adminUserUpdateSchema,
  appointmentListQuerySchema,
  appointmentUpdateSchema,
  idParamSchema,
  masterSchema,
  masterUpdateSchema,
  serviceSchema,
  serviceUpdateSchema,
  workingHoursPutSchema,
} from '../validation/schemas.js';
import {
  assertFutureSlot,
  createAppointment,
  listAppointments,
  rescheduleAppointment,
  serializeAppointment,
} from '../services/appointments.service.js';

export const adminRouter = Router();

// Every /admin/* route requires an authenticated admin.
adminRouter.use('/admin', requireAuth, requireAdmin);

type AppointmentListQuery = {
  from?: string;
  to?: string;
  masterId?: number;
  status?: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
  userId?: number;
};

// --- Masters -------------------------------------------------------------

adminRouter.get(
  '/admin/masters',
  asyncHandler(async (_req, res) => {
    const masters = await prisma.master.findMany({
      include: {
        hours: { orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] },
        services: { include: { service: true } },
      },
      orderBy: { name: 'asc' },
    });

    res.json({ masters });
  }),
);

adminRouter.post(
  '/admin/masters',
  validate({ body: masterSchema }),
  asyncHandler(async (req, res) => {
    const { serviceIds, ...data } = req.body as {
      name: string;
      phone?: string | null;
      bio?: string | null;
      isActive?: boolean;
      serviceIds?: number[];
    };

    const master = await prisma.master.create({
      data: {
        ...data,
        services: serviceIds?.length
          ? { create: serviceIds.map((serviceId) => ({ serviceId })) }
          : undefined,
      },
      include: { hours: true, services: { include: { service: true } } },
    });

    res.status(201).json({ master });
  }),
);

adminRouter.patch(
  '/admin/masters/:id',
  validate({ params: idParamSchema, body: masterUpdateSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const { serviceIds, ...data } = req.body as {
      name?: string;
      phone?: string | null;
      bio?: string | null;
      isActive?: boolean;
      serviceIds?: number[];
    };

    const existing = await prisma.master.findUnique({ where: { id } });
    if (!existing) throw notFound('Master not found');

    const master = await prisma.$transaction(async (tx) => {
      if (serviceIds) {
        await tx.masterService.deleteMany({ where: { masterId: id } });
        if (serviceIds.length > 0) {
          await tx.masterService.createMany({
            data: serviceIds.map((serviceId) => ({ masterId: id, serviceId })),
          });
        }
      }
      return tx.master.update({
        where: { id },
        data,
        include: { hours: true, services: { include: { service: true } } },
      });
    });

    res.json({ master });
  }),
);

adminRouter.delete(
  '/admin/masters/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const existing = await prisma.master.findUnique({ where: { id } });
    if (!existing) throw notFound('Master not found');

    // Keep history intact: deactivate instead of deleting when appointments exist.
    const appointmentCount = await prisma.appointment.count({ where: { masterId: id } });
    if (appointmentCount > 0) {
      await prisma.master.update({ where: { id }, data: { isActive: false } });
      res.json({ deactivated: true, message: 'Master has appointments and was deactivated instead' });
      return;
    }

    await prisma.master.delete({ where: { id } });
    res.status(204).end();
  }),
);

// Replaces the whole working-hours grid of a master.
adminRouter.put(
  '/admin/masters/:id/hours',
  validate({ params: idParamSchema, body: workingHoursPutSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const { hours } = req.body as {
      hours: { weekday: number; startMin: number; endMin: number }[];
    };

    const existing = await prisma.master.findUnique({ where: { id } });
    if (!existing) throw notFound('Master not found');

    const result = await prisma.$transaction(async (tx) => {
      await tx.workingHours.deleteMany({ where: { masterId: id } });
      if (hours.length > 0) {
        await tx.workingHours.createMany({
          data: hours.map((hour) => ({ ...hour, masterId: id })),
        });
      }
      return tx.workingHours.findMany({
        where: { masterId: id },
        orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }],
      });
    });

    res.json({ hours: result });
  }),
);

// --- Services ------------------------------------------------------------

adminRouter.get(
  '/admin/services',
  asyncHandler(async (_req, res) => {
    const services = await prisma.service.findMany({ orderBy: { name: 'asc' } });
    res.json({ services });
  }),
);

adminRouter.post(
  '/admin/services',
  validate({ body: serviceSchema }),
  asyncHandler(async (req, res) => {
    const service = await prisma.service.create({ data: req.body });
    res.status(201).json({ service });
  }),
);

adminRouter.patch(
  '/admin/services/:id',
  validate({ params: idParamSchema, body: serviceUpdateSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) throw notFound('Service not found');

    const service = await prisma.service.update({ where: { id }, data: req.body });
    res.json({ service });
  }),
);

adminRouter.delete(
  '/admin/services/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) throw notFound('Service not found');

    const appointmentCount = await prisma.appointment.count({ where: { serviceId: id } });
    if (appointmentCount > 0) {
      await prisma.service.update({ where: { id }, data: { isActive: false } });
      res.json({ deactivated: true, message: 'Service has appointments and was deactivated instead' });
      return;
    }

    await prisma.service.delete({ where: { id } });
    res.status(204).end();
  }),
);

// --- Users ---------------------------------------------------------------

adminRouter.get(
  '/admin/users',
  asyncHandler(async (req, res) => {
    const query = (req.query.search ?? '') as string;
    const users = await prisma.user.findMany({
      where: query
        ? {
            OR: [
              { email: { contains: query, mode: 'insensitive' } },
              { name: { contains: query, mode: 'insensitive' } },
              { phone: { contains: query } },
            ],
          }
        : {},
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        isBlocked: true,
        createdAt: true,
        _count: { select: { appointments: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      users: users.map(({ _count, ...user }) => ({
        ...user,
        createdAt: user.createdAt.toISOString(),
        appointmentCount: _count.appointments,
      })),
    });
  }),
);

adminRouter.patch(
  '/admin/users/:id',
  validate({ params: idParamSchema, body: adminUserUpdateSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) throw notFound('User not found');

    // Never let an admin lock themselves out of the panel.
    if (id === req.user!.id && (req.body.isBlocked || req.body.role === 'CLIENT')) {
      throw forbidden('You cannot block yourself or drop your own admin role');
    }

    const user = await prisma.user.update({ where: { id }, data: req.body });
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

// --- Appointments --------------------------------------------------------

adminRouter.get(
  '/admin/appointments',
  validate({ query: appointmentListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query_ = query<AppointmentListQuery>(req);

    const appointments = await listAppointments({
      from: query_.from ? new Date(query_.from) : undefined,
      to: query_.to ? new Date(query_.to) : undefined,
      masterId: query_.masterId,
      status: query_.status as never,
      userId: query_.userId,
    });

    res.json({ appointments });
  }),
);

// Admin creates an appointment on behalf of a client (phone booking).
adminRouter.post(
  '/admin/appointments',
  validate({ body: adminAppointmentCreateSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      masterId: number;
      serviceId: number;
      startsAt: Date;
      userId?: number;
      name?: string;
      phone?: string;
      email?: string;
      petName?: string;
      comment?: string;
    };

    assertFutureSlot(body.startsAt);

    let userId = body.userId ?? null;

    if (!userId && body.email) {
      const existing = await prisma.user.findUnique({ where: { email: body.email } });
      if (existing) {
        userId = existing.id;
      } else if (body.name && body.phone) {
        const user = await prisma.user.create({
          data: { email: body.email, passwordHash: '', name: body.name, phone: body.phone },
        });
        userId = user.id;
      }
    }

    if (userId) {
      const owner = await prisma.user.findUnique({ where: { id: userId } });
      if (!owner) throw notFound('User not found');
      if (owner.isBlocked) throw badRequest('User account is blocked');
    }

    const appointment = await createAppointment({
      masterId: body.masterId,
      serviceId: body.serviceId,
      startsAt: body.startsAt,
      userId,
      petName: body.petName ?? null,
      comment: body.comment ?? null,
    });

    res.status(201).json({ appointment });
  }),
);

adminRouter.patch(
  '/admin/appointments/:id',
  validate({ params: idParamSchema, body: appointmentUpdateSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: number }>(req);
    const { status, startsAt, comment, petName } = req.body as {
      status?: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
      startsAt?: Date;
      comment?: string | null;
      petName?: string | null;
    };

    const existing = await prisma.appointment.findUnique({ where: { id } });
    if (!existing) throw notFound('Appointment not found');

    // A reschedule goes through the same conflict checks as a client reschedule.
    if (startsAt) {
      assertFutureSlot(startsAt);
      const appointment = await rescheduleAppointment(id, startsAt, prisma);
      if (status || comment !== undefined || petName !== undefined) {
        const updated = await prisma.appointment.update({
          where: { id },
          data: {
            ...(status ? { status } : {}),
            ...(comment !== undefined ? { comment } : {}),
            ...(petName !== undefined ? { petName } : {}),
          },
          include: {
            master: { select: { id: true, name: true, phone: true } },
            service: { select: { id: true, name: true, priceCents: true, durationMin: true } },
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        });
        res.json({ appointment: serializeAppointment(updated) });
        return;
      }
      res.json({ appointment });
      return;
    }

    const updated = await prisma.appointment.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(comment !== undefined ? { comment } : {}),
        ...(petName !== undefined ? { petName } : {}),
      },
      include: {
        master: { select: { id: true, name: true, phone: true } },
        service: { select: { id: true, name: true, priceCents: true, durationMin: true } },
        user: { select: { id: true, name: true, email: true, phone: true } },
      },
    });

    res.json({ appointment: serializeAppointment(updated) });
  }),
);