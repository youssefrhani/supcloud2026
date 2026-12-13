import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { config } from './config/env';
import { requireCsrfHeader } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { filesRouter } from './modules/drive/files.routes';
import { foldersRouter } from './modules/drive/folders.routes';
import { trashRouter } from './modules/drive/trash.routes';
import { usersRouter } from './modules/users/users.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      // The API returns JSON; file content responses set their own policy.
      contentSecurityPolicy: false,
      // HSTS only makes sense when the app is served over HTTPS.
      strictTransportSecurity: config.cookieSecure,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api', requireCsrfHeader);
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/folders', foldersRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/trash', trashRouter);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
