import type { RequestHandler } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '../config/env.js';
import type { AuthUser } from '../types/auth.js';
import { AppError } from '../utils/http.js';

const jwks = createRemoteJWKSet(new URL(env.JWKS_URL));

async function verifyRequestToken(token: string): Promise<AuthUser> {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: env.BETTER_AUTH_URL,
    audience: env.BETTER_AUTH_URL,
  });

  if (!payload.sub) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token.');
  }

  return {
    userId: payload.sub,
    ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
    ...(typeof payload.name === 'string' ? { name: payload.name } : {}),
    ...(typeof payload.image === 'string' ? { image: payload.image } : {}),
  };
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const authorization = req.header('authorization');

    if (!authorization?.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }

    const token = authorization.slice('Bearer '.length).trim();

    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }

    req.user = await verifyRequestToken(token);
    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }

    next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token.'));
  }
};

export const optionalAuth: RequestHandler = async (req, res, next) => {
  if (!req.header('authorization')) {
    next();
    return;
  }

  await requireAuth(req, res, next);
};
