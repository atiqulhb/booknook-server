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
  mine: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createBookSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Book title is required.')
      .max(160, 'Book title must be 160 characters or fewer.'),
    author: z
      .string()
      .trim()
      .min(1, 'Author name is required.')
      .max(120, 'Author name must be 120 characters or fewer.'),
    category: bookCategorySchema,
    imageUrl: z
      .string()
      .trim()
      .url('A valid image URL is required.')
      .max(2048, 'Image URL is too long.'),
    description: z
      .string()
      .trim()
      .min(10, 'Description must be at least 10 characters.')
      .max(1200, 'Description must be 1200 characters or fewer.'),
    totalCopies: z.coerce
      .number()
      .int('Total copies must be a whole number.')
      .min(1, 'At least one copy is required.')
      .max(99, 'Total copies cannot exceed 99.'),
  })
  .strict();

export const updateBookSchema = createBookSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export type BookCategory = z.infer<typeof bookCategorySchema>;
export type ListBooksQuery = z.infer<typeof listBooksQuerySchema>;
export type CreateBookInput = z.infer<typeof createBookSchema>;
export type UpdateBookInput = z.infer<typeof updateBookSchema>;
