import { ObjectId, type Filter } from 'mongodb';
import { getDb } from '../db/mongo.js';
import type { BookCategory, ListBooksQuery } from '../schemas/book.js';
import { escapeRegex } from '../utils/regex.js';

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

export async function listBooks(query: ListBooksQuery) {
  const filter: Filter<BookDocument> = {};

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
