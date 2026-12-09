import { Router } from 'express';
import { env } from '../config/env.js';
import { checkDatabaseHealth, getDatabaseName } from '../config/database.js';
import { asyncHandler } from '../middleware/error.middleware.js';
import { AppError, sendSuccess } from '../utils/response.js';
import authRoutes from './auth.routes.js';
import registrationRoutes from './registration.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import intelligenceRoutes from './intelligence.routes.js';
import availabilityRoutes from './availability.routes.js';
import reconciliationRoutes from './reconciliation.routes.js';
import busRoutes from './bus.routes.js';
import bookingRoutes from './booking.routes.js';
import paymentRoutes from './payment.routes.js';
import companyPaymentSettingsRoutes from './companyPaymentSettings.routes.js';
import otpRoutes from './otp.routes.js';
import ticketRoutes from './ticket.routes.js';
import routeRoutes from './route.routes.js';
import scheduleRoutes from './schedule.routes.js';

const router = Router();

router.get('/', (req, res) => {
  return sendSuccess(res, {
    message: 'SmartMove Rwanda API is running',
    data: {
      name: 'SmartMove Rwanda API',
      version: '1.0.0',
      environment: env.NODE_ENV,
      endpoints: {
        api: '/api',
        health: '/api/health',
        databaseHealth: '/api/database/health',
        auth: '/api/auth/login',
        registration: '/api/auth/register/passenger',
        invitations: '/api/registration/invitations',
        dashboard: '/api/dashboard/summary',
        intelligence: '/api/intelligence/travel',
        availability: '/api/availability/trips',
        publicTrips: '/api/availability/public/trips',
        fleet: '/api/buses',
        reconciliation: '/api/reconciliation',
        bookings: '/api/bookings',
        payments: '/api/payments',
        companyPaymentSettings: '/api/company-payment-settings',
        otp: '/api/otp',
        tickets: '/api/tickets',
        routes: '/api/routes',
        schedules: '/api/schedules',
      },
    },
  });
});

router.get('/health', (req, res) => {
  return sendSuccess(res, {
    message: 'Service is healthy',
    data: {
      status: 'up',
      uptime: Number(process.uptime().toFixed(2)),
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    },
  });
});

router.get(
  '/database/health',
  asyncHandler(async (req, res) => {
    let health;

    try {
      health = await checkDatabaseHealth();
    } catch (error) {
      throw new AppError('Database connection failed', 503, { cause: error });
    }

    return sendSuccess(res, {
      message: 'Database connection successful',
      data: {
        status: health.status,
        database: health.database ?? getDatabaseName(),
        version: health.version,
        latencyMs: health.latencyMs,
        timestamp: new Date().toISOString(),
      },
    });
  }),
);

router.use('/auth', authRoutes);
router.use('/registration', registrationRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/intelligence', intelligenceRoutes);
router.use('/availability', availabilityRoutes);
router.use('/reconciliation', reconciliationRoutes);
router.use('/buses', busRoutes);
router.use('/bookings', bookingRoutes);
router.use('/payments', paymentRoutes);
router.use('/company-payment-settings', companyPaymentSettingsRoutes);
router.use('/otp', otpRoutes);
router.use('/tickets', ticketRoutes);
router.use('/routes', routeRoutes);
router.use('/schedules', scheduleRoutes);

export default router;
