import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { conflict, unauthorized } from '../errors.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validation/schemas.js';

export const authRouter = Router();

function publicUser(user: {
  id: number;
  email: string;
  name: string;
  phone: string;
  role: string;
  isBlocked: boolean;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    isBlocked: user.isBlocked,
  };
}

authRouter.post(
  '/register',
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const { email, password, name, phone } = req.body as {
      email: string;
      password: string;
      name: string;
      phone: string;
    };

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict('An account with this email already exists');

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const user = await prisma.user.create({
      data: { email, passwordHash, name, phone, role: 'CLIENT' },
    });

    res.status(201).json({ user: publicUser(user), token: signToken(user) });
  }),
);

authRouter.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string };

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw unauthorized('Invalid email or password');

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) throw unauthorized('Invalid email or password');

    if (user.isBlocked) throw unauthorized('Account is blocked');

    res.json({ user: publicUser(user), token: signToken(user) });
  }),
);