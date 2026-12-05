import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5001),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required.'),
  MONGODB_DB: z.string().min(1).default('booknook'),
  BETTER_AUTH_URL: z.url('BETTER_AUTH_URL must be a valid URL.'),
  CLIENT_ORIGIN: z.url('CLIENT_ORIGIN must be a valid URL.').default('http://localhost:3000'),
  BORROW_DAYS: z.coerce.number().int().min(1).max(90).default(7),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(parsed.error.issues);
  process.exit(1);
}

const betterAuthUrl = parsed.data.BETTER_AUTH_URL.replace(/\/+$/, '');
const clientOrigin = parsed.data.CLIENT_ORIGIN.replace(/\/+$/, '');

export const env = {
  ...parsed.data,
  BETTER_AUTH_URL: betterAuthUrl,
  CLIENT_ORIGIN: clientOrigin,
  JWKS_URL: `${betterAuthUrl}/api/auth/jwks`,
  isProduction: parsed.data.NODE_ENV === 'production',
};
