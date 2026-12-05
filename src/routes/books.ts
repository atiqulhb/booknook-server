import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { createBookSchema, listBooksQuerySchema, objectIdSchema } from '../schemas/book.js';
import { createBook, findBookById, listBooks } from '../services/books.js';
import { sendError, sendSuccess } from '../utils/http.js';

export const booksRouter = Router();

booksRouter.post('/', requireAuth, async (req, res) => {
  const parsed = createBookSchema.safeParse(req.body);

  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Please check the book details and try again.',
      parsed.error.issues,
    );
    return;
  }

  const user = req.user;

  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    return;
  }

  const book = await createBook({
    ...parsed.data,
    addedBy: {
      userId: user.userId,
      name: user.name ?? user.email ?? 'BookNook member',
      email: user.email ?? '',
    },
  });

  sendSuccess(res, book, 201);
});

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
