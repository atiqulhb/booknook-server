import { MongoClient, ServerApiVersion, type Db } from 'mongodb';
import { env } from '../config/env.js';

type MongoCache = {
  client: MongoClient | null;
  db: Db | null;
  connectionPromise: Promise<{ client: MongoClient; db: Db }> | null;
};

const globalForMongo = globalThis as typeof globalThis & {
  __booknookMongo?: MongoCache;
};

const cache: MongoCache =
  globalForMongo.__booknookMongo ?? {
    client: null,
    db: null,
    connectionPromise: null,
  };

globalForMongo.__booknookMongo = cache;

async function createIndexes(db: Db) {
  const books = db.collection('books');

  await books.createIndex(
    { createdAt: -1 },
    { name: 'books_createdAt_desc' },
  );
  await books.createIndex(
    { 'addedBy.userId': 1 },
    { name: 'books_addedBy_userId' },
  );

  const borrows = db.collection('borrows');

  await borrows.createIndex(
    { userId: 1, status: 1 },
    { name: 'borrows_userId_status' },
  );

  // A user can have at most one active borrow of the same book.
  await borrows.createIndex(
    { bookId: 1, userId: 1 },
    {
      name: 'borrows_active_unique',
      unique: true,
      partialFilterExpression: { status: 'active' },
    },
  );
}

export async function connectToDatabase() {
  if (cache.client && cache.db) {
    return { client: cache.client, db: cache.db };
  }

  if (cache.connectionPromise) {
    return cache.connectionPromise;
  }

  cache.connectionPromise = (async () => {
    const client = new MongoClient(env.MONGODB_URI, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      maxPoolSize: 10,
    });

    await client.connect();

    const db = client.db(env.MONGODB_DB);
    await db.command({ ping: 1 });
    await createIndexes(db);

    cache.client = client;
    cache.db = db;

    return { client, db };
  })();

  try {
    return await cache.connectionPromise;
  } catch (error) {
    cache.connectionPromise = null;
    throw error;
  }
}

export function getDb() {
  if (!cache.db) {
    throw new Error('Database is not connected. Call connectToDatabase() first.');
  }

  return cache.db;
}

export async function closeDatabase() {
  if (cache.client) {
    await cache.client.close();
  }

  cache.client = null;
  cache.db = null;
  cache.connectionPromise = null;
}
