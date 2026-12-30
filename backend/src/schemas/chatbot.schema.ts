import { z } from 'zod';

const uuidSchema = z.string().uuid();

export const CHATBOT_LIMITS = {
  maxMessageLength: 1000,
  maxTitleLength: 120,
  maxFeedbackCommentLength: 500,
  defaultPageLimit: 20,
  maxPageLimit: 50,
  maxOffset: 10_000,
} as const;

export const chatbotSessionParamsSchema = z
  .object({
    sessionId: uuidSchema,
  })
  .strict();

export const createChatbotSessionBodySchema = z
  .object({
    title: z.string().trim().min(1).max(CHATBOT_LIMITS.maxTitleLength).optional(),
  })
  .strict();

export const chatbotPaginationQuerySchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(CHATBOT_LIMITS.maxPageLimit)
      .default(CHATBOT_LIMITS.defaultPageLimit),
    offset: z.coerce
      .number()
      .int()
      .min(0)
      .max(CHATBOT_LIMITS.maxOffset)
      .default(0),
  })
  .strict();

export const chatbotFaqsQuerySchema = z
  .object({
    category: z.string().trim().min(1).max(60).optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(CHATBOT_LIMITS.maxPageLimit)
      .default(CHATBOT_LIMITS.defaultPageLimit),
    offset: z.coerce
      .number()
      .int()
      .min(0)
      .max(CHATBOT_LIMITS.maxOffset)
      .default(0),
  })
  .strict();

export const sendChatbotMessageBodySchema = z
  .object({
    sessionId: uuidSchema,
    content: z
      .string()
      .trim()
      .min(1, 'Message cannot be empty')
      .max(
        CHATBOT_LIMITS.maxMessageLength,
        `Message must be ${CHATBOT_LIMITS.maxMessageLength} characters or fewer`,
      ),
    preferredLanguage: z.enum(['en', 'ta', 'te', 'hi']).optional(),
  })
  .strict();

export const chatbotFeedbackBodySchema = z
  .object({
    sessionId: uuidSchema,
    messageId: uuidSchema,
    rating: z.union([z.literal(-1), z.literal(1)]),
    comment: z.string().trim().max(CHATBOT_LIMITS.maxFeedbackCommentLength).optional(),
  })
  .strict();

export type ChatbotSessionParams = z.infer<typeof chatbotSessionParamsSchema>;
export type CreateChatbotSessionBody = z.infer<typeof createChatbotSessionBodySchema>;
export type ChatbotPaginationQuery = z.infer<typeof chatbotPaginationQuerySchema>;
export type ChatbotFaqsQuery = z.infer<typeof chatbotFaqsQuerySchema>;
export type SendChatbotMessageBody = z.infer<typeof sendChatbotMessageBodySchema>;
export type ChatbotFeedbackBody = z.infer<typeof chatbotFeedbackBodySchema>;
