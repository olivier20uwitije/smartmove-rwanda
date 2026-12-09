import { PrismaClient } from '@prisma/client';
import { env, isProduction } from './env.js';
import { logger } from '../utils/logger.js';

const globalForPrisma = globalThis;

const prismaOptions = {
  log: isProduction ? ['error'] : ['warn', 'error'],
};

export const prisma =
  globalForPrisma.__smartmovePrisma ?? new PrismaClient(prismaOptions);

if (!isProduction) {
  globalForPrisma.__smartmovePrisma = prisma;
}

export async function checkDatabaseHealth() {
  const startedAt = Date.now();

  const rows = await prisma.$queryRaw`
    SELECT DATABASE() AS database_name, VERSION() AS version
  `;

  const latencyMs = Date.now() - startedAt;
  const row = Array.isArray(rows) ? rows[0] : null;

  return {
    status: 'up',
    database: row?.database_name ?? null,
    version: row?.version ?? null,
    latencyMs,
  };
}

export async function connectDatabase() {
  try {
    await prisma.$connect();
    const health = await checkDatabaseHealth();
    logger.info(
      `Database connected: ${health.database} (${health.version}) in ${health.latencyMs}ms`,
    );
    return health;
  } catch (error) {
    logger.error('Database connection failed', {
      message: error.message,
      code: error.code,
    });
    throw error;
  }
}

export async function disconnectDatabase() {
  await prisma.$disconnect();
  logger.info('Database connection closed');
}

export function getDatabaseName() {
  try {
    const url = new URL(env.DATABASE_URL);
    return url.pathname.replace(/^\//, '') || null;
  } catch {
    return null;
  }
}
