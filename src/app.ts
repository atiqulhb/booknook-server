import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { booksRouter } from './routes/books.js';
import { borrowsRouter } from './routes/borrows.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please try again later.',
        },
      },
    }),
  );

  const writeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) =>
      req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS',
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many write requests. Please slow down and try again.',
      },
    },
  });

  app.use('/books', writeLimiter, booksRouter);
  app.use('/borrows', writeLimiter, borrowsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
