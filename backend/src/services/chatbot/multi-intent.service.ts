import { classifyIntent } from './intent.service';

export const MAX_INTENTS_PER_MESSAGE = 3;

export interface SplitMessageResult {
  segments: string[];
  isMultiIntent: boolean;
  truncated: boolean;
  remainingCount: number;
}

const CONJUNCTION_SPLIT_PATTERN =
  /\s*(?:;\s*|&&|\b(?:and\s+also|and\s+then|and|also)\b|மற்றும்|మరియు|और)\s*/i;

/**
 * Splits a customer message into independent intent clauses ONLY when the clauses
 * resolve to distinct intents. Keeps single-intent multi-parameter queries intact
 * (e.g., "I have 150 photos and a budget of 1000. Which album is suitable?").
 */
export function splitMultiIntentMessage(rawMessage: string): SplitMessageResult {
  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return { segments: [], isMultiIntent: false, truncated: false, remainingCount: 0 };
  }

  // Never split comparison ("compare A and B") or range ("between 300 and 800") clauses.
  if (/\b(?:compare|comparison|difference\s+between|between\s+[\d₹])\b/i.test(trimmed)) {
    return { segments: [trimmed], isMultiIntent: false, truncated: false, remainingCount: 0 };
  }

  const parts = trimmed
    .split(CONJUNCTION_SPLIT_PATTERN)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3);

  if (parts.length <= 1) {
    return { segments: [trimmed], isMultiIntent: false, truncated: false, remainingCount: 0 };
  }

  // Keep distinct recognized intents only; prevent splitting parameter clauses of one intent.
  const distinctSegments: string[] = [];
  const seenIntents = new Set<string>();

  for (const part of parts) {
    const { intent } = classifyIntent(part);
    if (intent === 'unknown_intent' || intent === 'general_question') {
      continue;
    }
    if (!seenIntents.has(intent)) {
      seenIntents.add(intent);
      distinctSegments.push(part);
    }
  }

  if (distinctSegments.length <= 1) {
    return { segments: [trimmed], isMultiIntent: false, truncated: false, remainingCount: 0 };
  }

  const capped = distinctSegments.slice(0, MAX_INTENTS_PER_MESSAGE);
  const remainingCount = Math.max(0, distinctSegments.length - capped.length);

  return {
    segments: capped,
    isMultiIntent: true,
    truncated: remainingCount > 0,
    remainingCount,
  };
}
