import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { requireCsrfHeader } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api', requireCsrfHeader);
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
