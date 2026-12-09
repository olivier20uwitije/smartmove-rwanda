import { prisma } from '../config/database.js';
import { logger } from '../utils/logger.js';

export async function recordAudit({
  userId = null,
  action,
  entityType,
  entityId = null,
  details = null,
  req = null,
  client = prisma,
}) {
  try {
    await client.audit_logs.create({
      data: {
        user_id: userId ? BigInt(userId) : null,
        action,
        entity_type: entityType,
        entity_id: entityId ? BigInt(entityId) : null,
        ip_address: req?.ip || null,
        user_agent: req?.get?.('user-agent')?.slice(0, 500) || null,
        details: details ? JSON.stringify(details).slice(0, 60000) : null,
      },
    });
  } catch (error) {
    logger.warn('Failed to write audit log', { action, message: error.message });
  }
}

export async function recordSecurityEvent({
  userId = null,
  eventType,
  severity = 'LOW',
  details = null,
}) {
  try {
    await prisma.security_events.create({
      data: {
        user_id: userId ? BigInt(userId) : null,
        event_type: eventType,
        severity,
        details: details ? JSON.stringify(details).slice(0, 60000) : null,
      },
    });
  } catch (error) {
    logger.warn('Failed to write security event', { eventType, message: error.message });
  }
}

export default {
  recordAudit,
  recordSecurityEvent,
};
