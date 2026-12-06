import { env } from '../config/env.js';

const baseUrl = (
  process.env.SMOKE_BASE_URL ?? `http://localhost:${env.PORT}`
).replace(/\/+$/, '');

type Check = {
  name: string;
  run: () => Promise<string>;
};

const checks: Check[] = [
  {
    name: 'GET /books returns a public list',
    run: async () => {
      const res = await fetch(`${baseUrl}/books`);
      const body = (await res.json()) as {
        success?: boolean;
        data?: unknown[];
      };

      assert(res.status === 200, `expected 200, got ${res.status}`);
      assert(body.success === true, 'expected success: true');

      const data = body.data;
      assert(Array.isArray(data), 'expected data to be an array');

      return `${data.length} book(s)`;
    },
  },
  {
    name: 'GET /books/:id returns a book',
    run: async () => {
      const listRes = await fetch(`${baseUrl}/books?limit=1`);
      const list = (await listRes.json()) as {
        data?: Array<{ _id: string }>;
      };

      if (!Array.isArray(list.data) || list.data.length === 0) {
        return 'skipped (no books seeded)';
      }

      const [first] = list.data;
      assert(first !== undefined, 'expected at least one book');
      const res = await fetch(`${baseUrl}/books/${first._id}`);
      const body = (await res.json()) as { data?: { _id?: string } };

      assert(res.status === 200, `expected 200, got ${res.status}`);
      assert(body.data?._id === first._id, 'returned book id mismatch');

      return first._id;
    },
  },
  {
    name: 'GET /books/:id rejects a malformed id',
    run: async () => {
      const res = await fetch(`${baseUrl}/books/not-a-real-id`);

      assert(res.status === 400, `expected 400, got ${res.status}`);

      return '400 VALIDATION_ERROR';
    },
  },
  {
    name: 'GET /books/:id returns 404 for a missing book',
    run: async () => {
      const res = await fetch(`${baseUrl}/books/000000000000000000000000`);

      assert(res.status === 404, `expected 404, got ${res.status}`);

      return '404 NOT_FOUND';
    },
  },
  {
    name: 'POST /books requires authentication',
    run: async () => {
      const res = await fetch(`${baseUrl}/books`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });

      assert(res.status === 401, `expected 401, got ${res.status}`);

      return '401 UNAUTHORIZED';
    },
  },
  {
    name: 'GET /borrows requires authentication',
    run: async () => {
      const res = await fetch(`${baseUrl}/borrows`);

      assert(res.status === 401, `expected 401, got ${res.status}`);

      return '401 UNAUTHORIZED';
    },
  },
  {
    name: 'GET /books?mine=true requires authentication',
    run: async () => {
      const res = await fetch(`${baseUrl}/books?mine=true`);

      assert(res.status === 401, `expected 401, got ${res.status}`);

      return '401 UNAUTHORIZED';
    },
  },
  {
    name: 'GET /books rejects invalid query parameters',
    run: async () => {
      const res = await fetch(`${baseUrl}/books?limit=0`);

      assert(res.status === 400, `expected 400, got ${res.status}`);

      return '400 VALIDATION_ERROR';
    },
  },
  {
    name: 'CORS preflight allows the client origin',
    run: async () => {
      const res = await fetch(`${baseUrl}/books`, {
        method: 'OPTIONS',
        headers: {
          Origin: env.CLIENT_ORIGIN,
          'Access-Control-Request-Method': 'POST',
        },
      });

      const allowOrigin = res.headers.get('access-control-allow-origin');

      assert(
        res.status === 204 || res.status === 200,
        `expected 200/204, got ${res.status}`,
      );
      assert(
        allowOrigin === env.CLIENT_ORIGIN,
        `expected allow-origin ${env.CLIENT_ORIGIN}, got ${allowOrigin}`,
      );

      return env.CLIENT_ORIGIN;
    },
  },
  {
    name: 'Rate limit headers are present',
    run: async () => {
      const res = await fetch(`${baseUrl}/books`);
      const header = res.headers.get('ratelimit') ?? res.headers.get('ratelimit-policy');

      assert(header !== null, 'missing rate limit headers');

      return header;
    },
  },
];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  console.log(`BookNook API smoke tests → ${baseUrl}\n`);

  let passed = 0;
  let failed = 0;

  for (const check of checks) {
    try {
      const detail = await check.run();
      passed += 1;
      console.log(`PASS  ${check.name}${detail ? ` (${detail})` : ''}`);
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.log(`FAIL  ${check.name} → ${message}`);
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('\nSmoke tests could not run.');
  console.error(error instanceof Error ? error.message : error);
  console.error(`Is the API running at ${baseUrl}?`);
  process.exit(1);
});
