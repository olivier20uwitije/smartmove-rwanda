import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import corsMiddleware from './config/cors.js';
import { isProduction } from './config/env.js';
import { UPLOAD_ROOT } from './middleware/upload.middleware.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';

const app = express();

app.disable('x-powered-by');

app.use(helmet());
app.use(corsMiddleware);
app.use(
  express.json({
    limit: '1mb',
    verify: (req, res, buffer) => {
      req.rawBody = buffer?.length ? buffer.toString('utf8') : '';
    },
  }),
);
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(morgan(isProduction ? 'combined' : 'dev'));

app.use(
  '/uploads',
  express.static(UPLOAD_ROOT, {
    dotfiles: 'deny',
    fallthrough: false,
    maxAge: isProduction ? '7d' : 0,
    setHeaders(res) {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }),
);

app.use('/api', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
