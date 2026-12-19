import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { config } from '../config.js';

// Bootstrap account for the salon owner. Hardcoded on purpose: the deployment
// gets a working administrator without any environment variables.
// SECURITY WARNING: the password lives in the repository — override it with the
// ADMIN_PASSWORD variable or change it in the admin panel after the first login.
export const BOOTSTRAP_ADMIN = {
  email: 'strelok1945@gmail.com',
  password: process.env.ADMIN_PASSWORD ?? '333221',
  name: 'Администратор',
  phone: '+79990000000',
} as const;

export interface EnsureAdminResult {
  created: boolean;
  updated: boolean;
}

// Creates the bootstrap admin when it is missing, and afterwards keeps it an admin
// with an unblocked account. The password of an existing user is left untouched
// unless `force` is set (used by the CLI script).
export async function ensureBootstrapAdmin(
  options: { force?: boolean } = {},
): Promise<EnsureAdminResult> {
  const force = options.force ?? false;
  const { email, password, name, phone } = BOOTSTRAP_ADMIN;

  const existing = await prisma.user.findUnique({ where: { email } });

  if (!existing) {
    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    await prisma.user.create({
      data: { email, passwordHash, name, phone, role: 'ADMIN', isBlocked: false },
    });
    return { created: true, updated: false };
  }

  const data: { role?: 'ADMIN'; passwordHash?: string; isBlocked?: boolean } = {};
  if (existing.role !== 'ADMIN') data.role = 'ADMIN';
  if (existing.isBlocked) data.isBlocked = false;
  if (force) data.passwordHash = await bcrypt.hash(password, config.bcryptRounds);

  if (Object.keys(data).length === 0) {
    return { created: false, updated: false };
  }

  await prisma.user.update({ where: { id: existing.id }, data });
  return { created: false, updated: true };
}