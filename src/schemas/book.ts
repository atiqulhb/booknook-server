import { z } from 'zod';

export const bookCategorySchema = z.enum([
  'Fiction',
  'Science',
  'History',
  'Kids',
  'Others',
]);

export const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid MongoDB id.');

export const listBooksQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  category: bookCategorySchema.optional(),
  q: z.string().trim().max(120).optional(),
});

export type BookCategory = z.infer<typeof bookCategorySchema>;
export type ListBooksQuery = z.infer<typeof listBooksQuerySchema>;
