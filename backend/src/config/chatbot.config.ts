import { z } from 'zod';
import {
  APPROVED_GROQ_API_URL,
  DEFAULT_GROQ_MODEL,
  type ChatbotConfig,
} from '../types/chatbot.types';

const booleanStringSchema = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

const optionalNonEmptyString = z.preprocess((value) => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}, z.string().optional());

const chatbotEnvSchema = z.object({
  CHATBOT_ENABLED: booleanStringSchema.default(false),
  CHATBOT_CONTRACTS_VERIFIED: booleanStringSchema.default(false),
  CHATBOT_AI_PROVIDER: z.enum(['groq']).default('groq'),
  GROQ_API_KEY: optionalNonEmptyString,
  GROQ_MODEL: z.string().trim().min(1).max(120).default(DEFAULT_GROQ_MODEL),
  GROQ_API_URL: z
    .string()
    .trim()
    .refine(
      (value) => value === APPROVED_GROQ_API_URL,
      `GROQ_API_URL must match the approved endpoint: ${APPROVED_GROQ_API_URL}`,
    )
    .default(APPROVED_GROQ_API_URL),
  CHATBOT_LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30_000).default(8000),
  CHATBOT_LLM_MAX_TOKENS: z.coerce.number().int().min(50).max(350).default(350),
  CHATBOT_LLM_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(2),
  CHATBOT_LLM_REQUEST_BUDGET: z.coerce.number().int().min(1).max(10_000).default(100),
  CHATBOT_LLM_TOKEN_BUDGET: z.coerce.number().int().min(100).max(500_000).default(50_000),
});

function isPlaceholderSecret(value: string | undefined): boolean {
  if (!value) {
    return true;
  }
  const normalized = value.toLowerCase();
  return (
    normalized.startsWith('your_') ||
    normalized.startsWith('your-') ||
    normalized.startsWith('replace_') ||
    normalized.includes('placeholder')
  );
}

export const APPROVED_PAVAN_PROJECT_REF = 'tlojhceaanyuqezczjmu';
export const APPROVED_PAVAN_SUPABASE_URL = `https://${APPROVED_PAVAN_PROJECT_REF}.supabase.co`;

/**
 * Verifies that a Supabase URL strictly targets the approved Pavan testing project.
 * Rejects Ganesh or any other project URL.
 */
export function isApprovedPavanSupabaseUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === `${APPROVED_PAVAN_PROJECT_REF}.supabase.co`
    );
  } catch {
    return false;
  }
}

/**
 * Parses and validates backend-only chatbot environment configuration.
 * Never throws when GROQ_API_KEY is absent so the backend boots safely in rule/fallback mode.
 * Restricts GROQ_API_URL strictly to the approved Groq HTTPS endpoint.
 */
export function parseChatbotConfig(rawEnv: NodeJS.ProcessEnv = process.env): ChatbotConfig {
  const result = chatbotEnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const summary = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'chatbot'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid chatbot configuration: ${summary}`);
  }

  const data = result.data;
  const isLlmConfigured = !isPlaceholderSecret(data.GROQ_API_KEY);

  return {
    enabled: data.CHATBOT_ENABLED,
    contractsVerified: data.CHATBOT_CONTRACTS_VERIFIED,
    aiProvider: data.CHATBOT_AI_PROVIDER,
    groqApiKey: isLlmConfigured ? data.GROQ_API_KEY : undefined,
    groqModel: data.GROQ_MODEL,
    groqApiUrl: data.GROQ_API_URL,
    llmTimeoutMs: data.CHATBOT_LLM_TIMEOUT_MS,
    llmMaxTokens: data.CHATBOT_LLM_MAX_TOKENS,
    llmMaxConcurrency: data.CHATBOT_LLM_MAX_CONCURRENCY,
    llmRequestBudget: data.CHATBOT_LLM_REQUEST_BUDGET,
    llmTokenBudget: data.CHATBOT_LLM_TOKEN_BUDGET,
    isLlmConfigured,
  };
}
