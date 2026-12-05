import type { ErrorRequestHandler, RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError, sendError } from '../utils/http.js';

export const notFoundHandler: RequestHandler = (req, res) => {
  sendError(
    res,
    404,
    'NOT_FOUND',
    `Route ${req.method} ${req.originalUrl} was not found.`,
  );
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    sendError(res, error.status, error.code, error.message, error.details);
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Request body contains invalid JSON.');
    return;
  }

  console.error('Unhandled server error:', error);

  sendError(
    res,
    500,
    'INTERNAL_ERROR',
    env.isProduction ? 'Something went wrong.' : (error as Error).message,
  );
};
