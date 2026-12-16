import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email('Invalid email address');

export const phoneSchema = z
  .string()
  .trim()
  .min(5, 'Phone number is too short')
  .max(32, 'Phone number is too long')
  .regex(/^[+\d\s()-]+$/, 'Phone number contains invalid characters');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password is too long');

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().trim().min(2).max(120),
  phone: phoneSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: phoneSchema.optional(),
    email: emailSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'Nothing to update' });

export const petSchema = z.object({
  name: z.string().trim().min(1).max(120),
  breed: z.string().trim().max(120).nullish(),
  birthYear: z.number().int().min(1990).max(new Date().getFullYear()).nullish(),
  notes: z.string().trim().max(2000).nullish(),
});

export const petUpdateSchema = petSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Nothing to update' },
);

export const dateParamSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
});

export const slotsQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  serviceId: z.coerce.number().int().positive(),
});

// ISO datetime string -> Date
export const isoDateSchema = z
  .string()
  .datetime({ offset: true, message: 'Must be an ISO 8601 datetime' })
  .transform((value) => new Date(value));

export const guestAppointmentSchema = z.object({
  masterId: z.number().int().positive(),
  serviceId: z.number().int().positive(),
  startsAt: isoDateSchema,
  name: z.string().trim().min(2).max(120),
  phone: phoneSchema,
  email: emailSchema,
  petName: z.string().trim().min(1).max(120),
  petBreed: z.string().trim().max(120).optional(),
  petBirthYear: z.number().int().min(1990).max(new Date().getFullYear()).optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const rescheduleSchema = z.object({
  startsAt: isoDateSchema,
});

export const serviceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).nullish(),
  priceCents: z.number().int().positive().max(100_000_000),
  durationMin: z.number().int().min(5).max(8 * 60),
  isActive: z.boolean().optional(),
});

export const serviceUpdateSchema = serviceSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Nothing to update' },
);

export const workingHoursSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  startMin: z.number().int().min(0).max(24 * 60 - 15),
  endMin: z.number().int().min(15).max(24 * 60),
}).refine((data) => data.endMin - data.startMin >= 15, {
  message: 'Interval must be at least 15 minutes long',
  path: ['endMin'],
});

export const workingHoursPutSchema = z.object({
  hours: z.array(workingHoursSchema).max(7 * 24),
});

export const masterSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(32).nullish(),
  bio: z.string().trim().max(2000).nullish(),
  isActive: z.boolean().optional(),
  serviceIds: z.array(z.number().int().positive()).optional(),
});

export const masterUpdateSchema = masterSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Nothing to update' },
);

export const adminUserUpdateSchema = z
  .object({
    isBlocked: z.boolean().optional(),
    role: z.enum(['CLIENT', 'ADMIN']).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    phone: phoneSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'Nothing to update' });

export const appointmentListQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  masterId: z.coerce.number().int().positive().optional(),
  status: z.enum(['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW']).optional(),
  userId: z.coerce.number().int().positive().optional(),
});

export const appointmentUpdateSchema = z
  .object({
    status: z.enum(['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW']).optional(),
    startsAt: isoDateSchema.optional(),
    comment: z.string().trim().max(2000).nullish(),
    petName: z.string().trim().max(120).nullish(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'Nothing to update' });

export const adminAppointmentCreateSchema = z.object({
  masterId: z.number().int().positive(),
  serviceId: z.number().int().positive(),
  startsAt: isoDateSchema,
  userId: z.number().int().positive().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.optional(),
  email: emailSchema.optional(),
  petName: z.string().trim().min(1).max(120).optional(),
  comment: z.string().trim().max(2000).optional(),
});