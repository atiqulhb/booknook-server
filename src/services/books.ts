import { ObjectId, type Filter } from 'mongodb';
import { getDb } from '../db/mongo.js';
import type {
  BookCategory,
  CreateBookInput,
  ListBooksQuery,
} from '../schemas/book.js';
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
