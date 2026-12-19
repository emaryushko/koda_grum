import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './db.js';
import { ensureBootstrapAdmin, BOOTSTRAP_ADMIN } from './services/ensureAdmin.service.js';

const app = createApp();
let server: ReturnType<typeof app.listen> | undefined;

// The admin account is part of the code, so no environment variables are required.
// A failure here is logged but must not prevent the API from serving traffic.
async function bootstrap(): Promise<void> {
  try {
    const result = await ensureBootstrapAdmin();
    if (result.created || result.updated) {
      console.log(`Admin ${result.created ? 'created' : 'restored'}: ${BOOTSTRAP_ADMIN.email}`);
    }
  } catch (err) {
    console.error('Admin bootstrap failed:', err);
  }

  server = app.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}`);
  });
}

void bootstrap();

async function shutdown(signal: string): Promise<void> {
  console.log(`\n${signal} received, shutting down...`);
  if (!server) {
    await prisma.$disconnect();
    process.exit(0);
  }
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));