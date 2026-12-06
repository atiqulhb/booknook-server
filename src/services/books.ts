import { ObjectId, type Filter, type WithId } from 'mongodb';
import { getDb } from '../db/mongo.js';
import type {
  BookCategory,
  CreateBookInput,
  ListBooksQuery,
  UpdateBookInput,
} from '../schemas/book.js';
import { escapeRegex } from '../utils/regex.js';
import { countActiveBorrows } from './borrows.js';

export type BookDocument = {
  title: string;
  author: string;
  category: BookCategory;
  imageUrl: string;
  description: string;
  totalCopies: number;
  availableCopies: number;
  addedBy: {
    userId: string;
    name: string;
    email: string;
  };
  createdAt: Date;
  updatedAt: Date;
};

export function booksCollection() {
  return getDb().collection<BookDocument>('books');
}

export async function listBooks(query: ListBooksQuery, userId?: string) {
  const filter: Filter<BookDocument> = {};

  if (query.mine) {
    (filter as Record<string, unknown>)['addedBy.userId'] = userId;
  }

  if (query.category) {
    filter.category = query.category;
  }

  if (query.q) {
    const search = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [
      { title: search },
      { author: search },
    ];
  }

  let cursor = booksCollection().find(filter).sort({ createdAt: -1 });

  if (query.limit) {
    cursor = cursor.limit(query.limit);
  }

  return cursor.toArray();
}

export async function findBookById(id: string) {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  return booksCollection().findOne({ _id: new ObjectId(id) });
}

export type CreateBookRecordInput = CreateBookInput & {
  addedBy: BookDocument['addedBy'];
};

export async function createBook(input: CreateBookRecordInput) {
  const now = new Date();

  const document: BookDocument = {
    title: input.title,
    author: input.author,
    category: input.category,
    imageUrl: input.imageUrl,
    description: input.description,
    totalCopies: input.totalCopies,
    availableCopies: input.totalCopies,
    addedBy: input.addedBy,
    createdAt: now,
    updatedAt: now,
  };

  const result = await booksCollection().insertOne(document);

  return {
    ...document,
    _id: result.insertedId,
  };
}

export type UpdateBookResult =
  | { type: 'not_found' }
  | { type: 'forbidden' }
  | { type: 'conflict'; activeBorrows: number }
  | { type: 'ok'; book: WithId<BookDocument> };

export async function updateBookAsOwner(
  id: string,
  userId: string,
  input: UpdateBookInput,
): Promise<UpdateBookResult> {
  const bookId = new ObjectId(id);
  const existing = await booksCollection().findOne({ _id: bookId });

  if (!existing) {
    return { type: 'not_found' };
  }

  if (existing.addedBy.userId !== userId) {
    return { type: 'forbidden' };
  }

  const activeBorrows = await countActiveBorrows(bookId);
  const nextTotalCopies = input.totalCopies ?? existing.totalCopies;

  if (nextTotalCopies < activeBorrows) {
    return { type: 'conflict', activeBorrows };
  }

  const updates: Partial<BookDocument> = {};
  const mutableUpdates = updates as Record<string, unknown>;

  for (const [field, value] of Object.entries(input)) {
    if (value !== undefined) {
      mutableUpdates[field] = value;
    }
  }

  updates.availableCopies = nextTotalCopies - activeBorrows;
  updates.updatedAt = new Date();

  const updated = await booksCollection().findOneAndUpdate(
    { _id: bookId },
    { $set: updates },
    { returnDocument: 'after' },
  );

  if (!updated) {
    return { type: 'not_found' };
  }

  return { type: 'ok', book: updated };
}

export type DeleteBookResult =
  | { type: 'not_found' }
  | { type: 'forbidden' }
  | { type: 'conflict'; activeBorrows: number }
  | { type: 'ok' };

export async function deleteBookAsOwner(
  id: string,
  userId: string,
): Promise<DeleteBookResult> {
  const bookId = new ObjectId(id);
  const existing = await booksCollection().findOne({ _id: bookId });

  if (!existing) {
    return { type: 'not_found' };
  }

  if (existing.addedBy.userId !== userId) {
    return { type: 'forbidden' };
  }

  const activeBorrows = await countActiveBorrows(bookId);

  if (activeBorrows > 0) {
    return { type: 'conflict', activeBorrows };
  }

  const result = await booksCollection().deleteOne({ _id: bookId });

  if (result.deletedCount === 0) {
    return { type: 'not_found' };
  }

  return { type: 'ok' };
}
