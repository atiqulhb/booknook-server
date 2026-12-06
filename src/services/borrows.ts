import { MongoServerError, ObjectId, type WithId } from 'mongodb';
import { env } from '../config/env.js';
import { getDb } from '../db/mongo.js';
import type { BookDocument } from './books.js';

export type BorrowStatus = 'active' | 'returned';

export type BorrowDocument = {
  bookId: ObjectId;
  userId: string;
  borrowedAt: Date;
  dueAt: Date;
  returnedAt: Date | null;
  status: BorrowStatus;
};

export function borrowsCollection() {
  return getDb().collection<BorrowDocument>('borrows');
}

function booksCollection() {
  return getDb().collection<BookDocument>('books');
}

export function countActiveBorrows(bookId: ObjectId) {
  return borrowsCollection().countDocuments({
    bookId,
    status: 'active',
  });
}

export type CreateBorrowResult =
  | { type: 'not_found' }
  | { type: 'already_borrowed' }
  | { type: 'no_copies' }
  | { type: 'ok'; borrow: WithId<BorrowDocument>; book: WithId<BookDocument> };

export async function createBorrow(
  userId: string,
  bookId: string,
): Promise<CreateBorrowResult> {
  const objectId = new ObjectId(bookId);

  const existing = await borrowsCollection().findOne({
    bookId: objectId,
    userId,
    status: 'active',
  });

  if (existing) {
    return { type: 'already_borrowed' };
  }

  const book = await booksCollection().findOneAndUpdate(
    { _id: objectId, availableCopies: { $gt: 0 } },
    {
      $inc: { availableCopies: -1 },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: 'after' },
  );

  if (!book) {
    const exists = await booksCollection().findOne(
      { _id: objectId },
      { projection: { _id: 1 } },
    );

    return exists ? { type: 'no_copies' } : { type: 'not_found' };
  }

  const borrowedAt = new Date();
  const dueAt = new Date(borrowedAt.getTime() + env.BORROW_DAYS * 86_400_000);

  const borrow: BorrowDocument = {
    bookId: objectId,
    userId,
    borrowedAt,
    dueAt,
    returnedAt: null,
    status: 'active',
  };

  try {
    const result = await borrowsCollection().insertOne(borrow);

    return {
      type: 'ok',
      borrow: { ...borrow, _id: result.insertedId },
      book,
    };
  } catch (error) {
    // Restore the copy because the borrow record was not created.
    await booksCollection().updateOne(
      { _id: objectId },
      { $inc: { availableCopies: 1 } },
    );

    if (error instanceof MongoServerError && error.code === 11000) {
      return { type: 'already_borrowed' };
    }

    throw error;
  }
}
