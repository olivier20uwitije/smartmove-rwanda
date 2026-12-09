import app from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { logger } from './utils/logger.js';

let server = null;
let shuttingDown = false;

async function startServer() {
  try {
    await connectDatabase();
  } catch {
    logger.warn(
      'Starting HTTP server without a database connection. /api/database/health will report the failure.',
    );
  }

  server = app.listen(env.PORT, () => {
    logger.info(
      `SmartMove Rwanda API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`,
    );
  });

  server.on('error', (error) => {
    logger.error('HTTP server error', {
      message: error.message,
      code: error.code,
    });
    process.exit(1);
  });
}

async function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  logger.info(`${signal} received. Shutting down gracefully...`);

  if (server) {
    await new Promise((resolve) => server.close(resolve));
    logger.info('HTTP server closed');
  }

  try {
    await disconnectDatabase();
  } catch (error) {
    logger.error('Failed to close database connection', {
      message: error.message,
    });
  }

  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    message: reason instanceof Error ? reason.message : String(reason),
  });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', {
    message: error.message,
    stack: error.stack,
  });
  shutdown('uncaughtException');
});

startServer();
