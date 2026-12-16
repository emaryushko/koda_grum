import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { prisma } from '../db.js';
import { config } from '../config.js';
import { forbidden, unauthorized } from '../errors.js';

export type AuthUser = {
  id: number;
  email: string;
  name: string;
  role: Role;
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export type JwtPayload = { sub: number; role: Role };

export function signToken(user: { id: number; role: Role }): string {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  } as jwt.SignOptions);
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

function verifyToken(token: string): JwtPayload {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as unknown;
    const { sub, role } = payload as JwtPayload;
    return { sub: Number(sub), role };
  } catch {
    throw unauthorized('Invalid or expired token');
  }
}

// Requires a valid token; a blocked account is rejected.
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) throw unauthorized();

    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw unauthorized('User no longer exists');
    if (user.isBlocked) throw forbidden('Account is blocked');

    req.user = { id: user.id, email: user.email, name: user.name, role: user.role };
    next();
  } catch (err) {
    next(err);
  }
}

// Attaches the user when a token is present, but does not require it.
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) return next();

    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (user && !user.isBlocked) {
      req.user = { id: user.id, email: user.email, name: user.name, role: user.role };
    }
    next();
  } catch {
    // A bad token on a public route is simply ignored.
    next();
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== 'ADMIN') return next(forbidden('Admin access required'));
  next();
}