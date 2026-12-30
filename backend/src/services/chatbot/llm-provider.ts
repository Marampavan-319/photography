import { z } from 'zod';
import {
  APPROVED_GROQ_API_URL,
  type ChatbotAiProvider,
  type ChatbotConfig,
  type LlmGenerateRequest,
  type LlmGenerateResult,
} from '../../types/chatbot.types';

/**
 * Provider-independent abstraction for hybrid chatbot LLM completion.
 */
export interface LlmProvider {
  readonly name: ChatbotAiProvider;
  readonly model: string;
  isAvailable(): boolean;
  generateReply(request: LlmGenerateRequest): Promise<LlmGenerateResult>;
}

export type FetchLike = typeof fetch;

export type LlmErrorReason =
  | 'not_configured'
  | 'invalid_endpoint'
  | 'concurrency_limited'
  | 'rate_limited'
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'timeout'
  | 'invalid_response'
  | 'empty_response'
  | 'upstream_error'
  | 'network_error';

export class LlmUnavailableError extends Error {
  public readonly reason: LlmErrorReason;
  public readonly statusCode?: number;
  public readonly retryAfterSeconds?: number;

  constructor(
    reason: LlmErrorReason,
    message: string,
    options: { statusCode?: number; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = 'LlmUnavailableError';
    this.reason = reason;
    this.statusCode = options.statusCode;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

const groqResponseSchema = z.object({
  model: z.string().min(1).optional(),
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable().optional(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      total_tokens: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

function parseRetryAfterSeconds(headerValue: string | null): number | undefined {
  if (!headerValue) {
    return undefined;
  }
  const numeric = Number(headerValue.trim());
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.ceil(numeric);
  }
  const parsedDate = Date.parse(headerValue);
  if (Number.isFinite(parsedDate)) {
    return Math.max(0, Math.ceil((parsedDate - Date.now()) / 1000));
  }
  return undefined;
}

/**
 * Removes any internal model reasoning tags (e.g. <think>...</think>) so reasoning
 * traces are never exposed to customers.
 */
function stripInternalReasoning(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

/**
 * Groq Cloud provider adapter using native Node.js fetch (no third-party SDK).
 *
 * Security & free-tier protections:
 * - Strictly restricted to APPROVED_GROQ_API_URL to prevent credential leakage.
 * - No automatic retries, no paid-plan upgrades, no paid-provider fallback.
 * - Bounded in-flight concurrency (not a persistent counter).
 * - Never exposes upstream error bodies, credentials, or internal reasoning.
 */
export class GroqLlmProvider implements LlmProvider {
  public readonly name: ChatbotAiProvider = 'groq';
  public readonly model: string;
  private readonly apiKey?: string;
  private readonly apiUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly defaultMaxTokens: number;
  private readonly maxConcurrency: number;
  private readonly fetchImpl: FetchLike;
  private activeRequests = 0;

  constructor(config: ChatbotConfig, fetchImpl: FetchLike = globalThis.fetch) {
    this.model = config.groqModel;
    this.apiKey = config.groqApiKey;
    this.apiUrl = config.groqApiUrl;
    this.defaultTimeoutMs = config.llmTimeoutMs;
    this.defaultMaxTokens = Math.min(config.llmMaxTokens, 350);
    this.maxConcurrency = Math.max(1, config.llmMaxConcurrency);
    this.fetchImpl = fetchImpl;
  }

  public isAvailable(): boolean {
    return (
      typeof this.apiKey === 'string' &&
      this.apiKey.length > 0 &&
      this.apiUrl === APPROVED_GROQ_API_URL
    );
  }

  public async generateReply(request: LlmGenerateRequest): Promise<LlmGenerateResult> {
    if (this.apiUrl !== APPROVED_GROQ_API_URL) {
      throw new LlmUnavailableError('invalid_endpoint', 'Disallowed LLM endpoint.');
    }

    if (!this.apiKey || this.apiKey.length === 0) {
      throw new LlmUnavailableError('not_configured', 'Groq API key is not configured.');
    }

    if (this.activeRequests >= this.maxConcurrency) {
      throw new LlmUnavailableError(
        'concurrency_limited',
        'AI assistant is busy handling other requests.',
      );
    }

    const maxTokens = Math.max(50, Math.min(request.maxTokens || this.defaultMaxTokens, 350));
    const timeoutMs = Math.max(1000, Math.min(request.timeoutMs || this.defaultTimeoutMs, 30_000));

    const payload = {
      model: this.model,
      messages: [
        { role: 'system' as const, content: request.systemPrompt },
        ...request.history.map((turn) => ({
          role: turn.role,
          content: turn.content,
        })),
        { role: 'user' as const, content: request.userMessage },
      ],
      max_tokens: maxTokens,
      temperature: 0.2,
    };

    this.activeRequests += 1;
    try {
      let response: Response;
      try {
        response = await this.fetchImpl(this.apiUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs),
          redirect: 'error',
        });
      } catch (error) {
        if (
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        ) {
          throw new LlmUnavailableError('timeout', 'LLM request timed out.');
        }
        throw new LlmUnavailableError('network_error', 'LLM network request failed.');
      }

      if (!response.ok) {
        const status = response.status;
        if (status === 429) {
          throw new LlmUnavailableError('rate_limited', 'LLM free-tier rate limit reached.', {
            statusCode: 429,
            retryAfterSeconds: parseRetryAfterSeconds(response.headers.get('retry-after')),
          });
        }
        if (status === 400) {
          throw new LlmUnavailableError('bad_request', 'LLM request rejected.', { statusCode: 400 });
        }
        if (status === 401) {
          throw new LlmUnavailableError('unauthorized', 'LLM authentication failed.', {
            statusCode: 401,
          });
        }
        if (status === 403) {
          throw new LlmUnavailableError('forbidden', 'LLM access denied.', { statusCode: 403 });
        }
        throw new LlmUnavailableError('upstream_error', 'LLM provider unavailable.', {
          statusCode: status,
        });
      }

      let rawJson: unknown;
      try {
        rawJson = await response.json();
      } catch {
        throw new LlmUnavailableError('invalid_response', 'LLM returned invalid JSON.');
      }

      const parsed = groqResponseSchema.safeParse(rawJson);
      if (!parsed.success) {
        throw new LlmUnavailableError('invalid_response', 'LLM returned unexpected format.');
      }

      const rawText = parsed.data.choices[0]?.message.content ?? '';
      const cleaned = stripInternalReasoning(rawText);
      if (!cleaned) {
        throw new LlmUnavailableError('empty_response', 'LLM returned an empty response.');
      }

      return {
        text: cleaned,
        provider: this.name,
        model: parsed.data.model ?? this.model,
        tokensUsed: parsed.data.usage?.total_tokens,
      };
    } finally {
      this.activeRequests -= 1;
    }
  }
}

export function createLlmProvider(config: ChatbotConfig, fetchImpl?: FetchLike): LlmProvider {
  return new GroqLlmProvider(config, fetchImpl);
}
