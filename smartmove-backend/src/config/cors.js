import cors from 'cors';
import { env } from './env.js';

const configuredOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const requiredProductionOrigins = [
  'https://smartmove-rwanda-booking.vercel.app',
  'https://smartmove-rwanda-booking-olivier20uwitije.vercel.app',
  'https://smartmove-rwanda-booking-f6foqan0q-olivier20uwitije.vercel.app',
];

const developmentOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const allowedOrigins = [
  ...new Set([...configuredOrigins, ...requiredProductionOrigins, ...developmentOrigins]),
];

const allowAllOrigins = allowedOrigins.includes('*');
const projectPreviewOriginPattern =
  /^https:\/\/smartmove-rwanda-booking[a-z0-9-]*\.vercel\.app$/i;

function isAllowedOrigin(origin) {
  if (!origin || allowAllOrigins || allowedOrigins.includes(origin)) {
    return true;
  }

  return projectPreviewOriginPattern.test(origin);
}

export const corsOptions = {
  origin(origin, callback) {
    return callback(null, isAllowedOrigin(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'Accept',
    'Origin',
    'X-Requested-With',
    'X-Company-Id',
    'Idempotency-Key',
  ],
  optionsSuccessStatus: 204,
  maxAge: 86400,
};

export const corsMiddleware = cors(corsOptions);

export default corsMiddleware;
