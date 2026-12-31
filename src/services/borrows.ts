import { MongoServerError, ObjectId, type WithId } from 'mongodb';
import { env } from '../config/env.js';
import { getDb } from '../db/mongo.js';
import type { BookDocument } from './books.js';

export type BorrowStatus = 'active' | 'returned';

export type BorrowDocument = {
  bookId: ObjectId;
  bookTitleSnapshot: string;
  bookImageSnapshot: string;
  userId: string;
  userNameSnapshot: string;
  userEmailSnapshot: string;
  borrowedAt: Date;
  dueAt: Date;
  returnedAt: Date | null;
  status: BorrowStatus;
};

export type BorrowerSnapshot = {
  userId: string;
  name?: string | undefined;
  email?: string | undefined;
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
  borrower: BorrowerSnapshot,
  bookId: string,
): Promise<CreateBorrowResult> {
  const { userId } = borrower;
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
    bookTitleSnapshot: book.title,
    bookImageSnapshot: book.imageUrl,
    userId,
    userNameSnapshot: borrower.name ?? 'BookNook member',
    userEmailSnapshot: borrower.email ?? '',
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

export type BorrowWithBook = WithId<BorrowDocument> & {
  book: WithId<BookDocument> | null;
};

export async function listActiveBorrows(userId: string): Promise<BorrowWithBook[]> {
  const active = await borrowsCollection()
    .find({ userId, status: 'active' })
    .sort({ borrowedAt: -1 })
    .toArray();

  if (active.length === 0) {
    return [];
  }

  const bookIds = [...new Set(active.map((borrow) => borrow.bookId.toString()))];
  const books = await booksCollection()
    .find({ _id: { $in: bookIds.map((id) => new ObjectId(id)) } })
    .toArray();

  const booksById = new Map(books.map((book) => [book._id.toString(), book]));

  return active.map((borrow) => ({
    ...borrow,
    book: booksById.get(borrow.bookId.toString()) ?? null,
  }));
}

export type ReturnBorrowResult =
  | { type: 'not_found' }
  | { type: 'already_returned' }
  | { type: 'ok'; borrow: WithId<BorrowDocument>; book: WithId<BookDocument> | null };

export async function returnBorrow(
  userId: string,
  borrowId: string,
): Promise<ReturnBorrowResult> {
  const id = new ObjectId(borrowId);

  // Atomic transition: only one request can flip an active borrow to returned.
  const borrow = await borrowsCollection().findOneAndUpdate(
    { _id: id, userId, status: 'active' },
    {
      $set: {
        status: 'returned',
        returnedAt: new Date(),
      },
    },
    { returnDocument: 'after' },
  );

  if (!borrow) {
    const existing = await borrowsCollection().findOne({ _id: id, userId });

    return existing ? { type: 'already_returned' } : { type: 'not_found' };
  }

  // Put the copy back, but never let availableCopies exceed totalCopies.
  await booksCollection().updateOne(
    {
      _id: borrow.bookId,
      $expr: { $lt: ['$availableCopies', '$totalCopies'] },
    },
    {
      $inc: { availableCopies: 1 },
      $set: { updatedAt: new Date() },
    },
  );

  const book = await booksCollection().findOne({ _id: borrow.bookId });

  return { type: 'ok', borrow, book };
}
