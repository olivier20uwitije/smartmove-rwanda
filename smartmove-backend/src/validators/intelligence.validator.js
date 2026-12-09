import { z } from 'zod';

export const assistantMessageSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(2, 'Ask a question with at least two characters')
      .max(1000, 'Keep your question under 1000 characters'),
    conversationId: z
      .union([z.string().trim().max(30), z.number().int().positive()])
      .optional(),
  })
  .strict();

export default {
  assistantMessageSchema,
};
