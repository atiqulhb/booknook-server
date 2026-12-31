import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { objectIdSchema } from '../schemas/book.js';
import { borrowSchema } from '../schemas/borrow.js';
import { createBorrow, listActiveBorrows, returnBorrow } from '../services/borrows.js';
import { sendError, sendSuccess } from '../utils/http.js';

export const borrowsRouter = Router();

borrowsRouter.post('/', requireAuth, async (req, res) => {
  const parsed = borrowSchema.safeParse(req.body);

  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'A valid book id is required.',
      parsed.error.issues,
    );
    return;
  }

  const user = req.user;

  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    return;
  }

  const result = await createBorrow(
    {
      userId: user.userId,
      name: user.name,
      email: user.email,
    },
    parsed.data.bookId,
  );

  switch (result.type) {
    case 'not_found':
      sendError(res, 404, 'NOT_FOUND', 'Book not found.');
      return;
    case 'already_borrowed':
      sendError(res, 409, 'CONFLICT', 'You already have an active borrow for this book.');
      return;
    case 'no_copies':
      sendError(res, 409, 'CONFLICT', 'No copies of this book are currently available.');
      return;
    case 'ok':
      sendSuccess(res, { borrow: result.borrow, book: result.book }, 201);
      return;
  }
});

borrowsRouter.get('/', requireAuth, async (req, res) => {
  const user = req.user;

  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    return;
  }

  const borrows = await listActiveBorrows(user.userId);
  sendSuccess(res, borrows);
});

borrowsRouter.delete('/:id', requireAuth, async (req, res) => {
  const idParsed = objectIdSchema.safeParse(req.params.id);

  if (!idParsed.success) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid borrow id.');
    return;
  }

  const user = req.user;

  if (!user) {
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    return;
  }

  const result = await returnBorrow(user.userId, idParsed.data);

  switch (result.type) {
    case 'not_found':
      sendError(res, 404, 'NOT_FOUND', 'Borrow record not found.');
      return;
    case 'already_returned':
      sendError(res, 409, 'CONFLICT', 'This book has already been returned.');
      return;
    case 'ok':
      sendSuccess(res, { borrow: result.borrow, book: result.book });
      return;
  }
});
