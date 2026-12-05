import { ObjectId } from 'mongodb';
import { getDb } from '../db/mongo.js';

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

export function countActiveBorrows(bookId: ObjectId) {
  return borrowsCollection().countDocuments({
    bookId,
    status: 'active',
  });
}
