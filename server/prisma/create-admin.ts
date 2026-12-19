import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { BOOTSTRAP_ADMIN, ensureBootstrapAdmin } from '../src/services/ensureAdmin.service.js';

const prisma = new PrismaClient();

// Optional CLI helper: re-applies the bootstrap admin credentials from the code
// (BOOTSTRAP_ADMIN), overwriting the current password.
//
// Usage: npm run create:admin
async function main(): Promise<void> {
  const result = await ensureBootstrapAdmin({ force: true });

  console.log(
    `Admin ready: ${BOOTSTRAP_ADMIN.email} ` +
      `(${result.created ? 'created' : result.updated ? 'password reset' : 'unchanged'})`,
  );
}

main()
  .catch((err) => {
    console.error('Create admin failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });