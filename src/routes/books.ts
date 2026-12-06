import { Router } from 'express';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import {
  createBookSchema,
  listBooksQuerySchema,
  objectIdSchema,
  updateBookSchema,
} from '../schemas/book.js';
import {
  createBook,
  deleteBookAsOwner,
  findBookById,
  listBooks,
  updateBookAsOwner,
} from '../services/books.js';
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

booksRouter.patch('/:id', requireAuth, async (req, res) => {
  const idParsed = objectIdSchema.safeParse(req.params.id);

  if (!idParsed.success) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid book id.');
    return;
  }

  const bodyParsed = updateBookSchema.safeParse(req.body);

  if (!bodyParsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Please check the book details and try again.',
      bodyParsed.error.issues,
    );
    return;
  }

  const user = req.user;

  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    return;
  }

  const result = await updateBookAsOwner(
    idParsed.data,
    user.userId,
    bodyParsed.data,
  );

  switch (result.type) {
    case 'not_found':
      sendError(res, 404, 'NOT_FOUND', 'Book not found.');
      return;
    case 'forbidden':
      sendError(res, 403, 'FORBIDDEN', 'You can only edit books you added.');
      return;
    case 'conflict':
      sendError(
        res,
        409,
        'CONFLICT',
        `This book has ${result.activeBorrows} active borrow(s). Total copies cannot be lower than that.`,
      );
      return;
    case 'ok':
      sendSuccess(res, result.book);
      return;
  }
});

booksRouter.delete('/:id', requireAuth, async (req, res) => {
  const idParsed = objectIdSchema.safeParse(req.params.id);

  if (!idParsed.success) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid book id.');
    return;
  }

  const user = req.user;

  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    return;
  }

  const result = await deleteBookAsOwner(idParsed.data, user.userId);

  switch (result.type) {
    case 'not_found':
      sendError(res, 404, 'NOT_FOUND', 'Book not found.');
      return;
    case 'forbidden':
      sendError(res, 403, 'FORBIDDEN', 'You can only delete books you added.');
      return;
    case 'conflict':
      sendError(
        res,
        409,
        'CONFLICT',
        `This book has ${result.activeBorrows} active borrow(s) and cannot be deleted until all copies are returned.`,
      );
      return;
    case 'ok':
      sendSuccess(res, { id: idParsed.data });
      return;
  }
});

booksRouter.get('/', optionalAuth, async (req, res) => {
  const parsed = listBooksQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid query parameters.', parsed.error.issues);
    return;
  }

  if (parsed.data.mine && !req.user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Sign in to view your books.');
    return;
  }

  const books = await listBooks(parsed.data, req.user?.userId);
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
