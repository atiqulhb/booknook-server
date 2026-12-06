import { z } from 'zod';
import { objectIdSchema } from './book.js';

export const borrowSchema = z.object({
  bookId: objectIdSchema,
});

export type BorrowInput = z.infer<typeof borrowSchema>;
