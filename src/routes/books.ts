import { Router } from 'express';
import { listBooksQuerySchema, objectIdSchema } from '../schemas/book.js';
import { findBookById, listBooks } from '../services/books.js';
import { sendError, sendSuccess } from '../utils/http.js';

export const booksRouter = Router();

booksRouter.get('/', async (req, res) => {
  const parsed = listBooksQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid query parameters.', parsed.error.issues);
    return;
  }

  const books = await listBooks(parsed.data);
  sendSuccess(res, books);
});

booksRouter.get('/:id', async (req, res) => {
  const parsed = objectIdSchema.safeParse(req.params.id);

  if (!parsed.success) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid book id.');
    return;
  }

  const book = await findBookById(parsed.data);

  if (!book) {
    sendError(res, 404, 'NOT_FOUND', 'Book not found.');
    return;
  }

  sendSuccess(res, book);
});
