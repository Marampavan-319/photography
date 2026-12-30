/**
 * Multilingual detection, native-script numeral normalization, budget extraction,
 * localized deterministic response templates, and privacy-safe routing metrics
 * for Mindful AI Assistant.
 *
 * Supported languages: en (English), ta (Tamil), te (Telugu), hi (Hindi)
 * Best-effort transliteration detection: tanglish, hinglish, telugish, mixed
 *
 * NOTE: Transliteration support is best-effort keyword matching — not a full NLP transliterator.
 * Product names, order references, INR amounts, dimensions, and photo counts are never translated.
 */

export type ChatbotLanguage = 'en' | 'ta' | 'te' | 'hi';
export type ChatbotLanguageHint = ChatbotLanguage | 'tanglish' | 'hinglish' | 'telugish' | 'mixed';

export interface LanguageDetectionResult {
  language: ChatbotLanguage;
  hint: ChatbotLanguageHint;
  confidence: number;
  explicitlyRequested: boolean;
}

export interface ChatbotRoutingMetrics {
  source: 'rule' | 'faq' | 'database' | 'llm' | 'fallback';
  detectedLanguage: ChatbotLanguage;
  languageHint: ChatbotLanguageHint;
  intentCount: number;
  isMultiIntent: boolean;
  requiresAuth: boolean;
  fallbackUsed: boolean;
  latencyMs: number;
}

const TAMIL_RANGE = /[\u0B80-\u0BFF]/;
const TELUGU_RANGE = /[\u0C00-\u0C7F]/;
const DEVANAGARI_RANGE = /[\u0900-\u097F]/;

const TANGLISH_KEYWORDS = ['enkitta', 'irukku', 'enna', 'vangalam', 'venum', 'evlo', 'vilai', 'kidaikum', 'nalla', 'vanakkam'];
const HINGLISH_KEYWORDS = ['mujhe', 'chahiye', 'kitna', 'kitne', 'milega', 'milegi', 'batao', 'kya', 'mera', 'meri', 'namaste'];
const TELUGISH_KEYWORDS = ['naaku', 'kavali', 'entha', 'dorukuthundi', 'unnayi', 'cheppandi', 'namaskaram', 'ela'];

const EXPLICIT_LANGUAGE_PATTERNS: ReadonlyArray<{ pattern: RegExp; language: ChatbotLanguage }> = [
  { pattern: /\b(?:in|reply\s+in|respond\s+in|speak)\s+tamil\b|\btamil\s+la\b/i, language: 'ta' },
  { pattern: /\b(?:in|reply\s+in|respond\s+in|speak)\s+telugu\b|\btelugu\s+lo\b/i, language: 'te' },
  { pattern: /\b(?:in|reply\s+in|respond\s+in|speak)\s+hindi\b|\bhindi\s+mein\b/i, language: 'hi' },
  { pattern: /\b(?:in|reply\s+in|respond\s+in|speak)\s+english\b/i, language: 'en' },
];

/**
 * Converts Tamil (௦-௯), Telugu (౦-౯), and Devanagari (०-९) numerals to ASCII digits.
 */
export function normalizeNativeNumerals(input: string): string {
  return input
    .replace(/[\u0BE6-\u0BEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0be6))
    .replace(/[\u0C66-\u0C6F]/g, (ch) => String(ch.charCodeAt(0) - 0x0c66))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));
}

export function detectLanguage(rawText: string): LanguageDetectionResult {
  for (const entry of EXPLICIT_LANGUAGE_PATTERNS) {
    if (entry.pattern.test(rawText)) {
      return {
        language: entry.language,
        hint: entry.language,
        confidence: 1,
        explicitlyRequested: true,
      };
    }
  }

  const hasTa = TAMIL_RANGE.test(rawText);
  const hasTe = TELUGU_RANGE.test(rawText);
  const hasHi = DEVANAGARI_RANGE.test(rawText);
  const scriptCount = Number(hasTa) + Number(hasTe) + Number(hasHi);

  if (scriptCount > 1) {
    const primary: ChatbotLanguage = hasTa ? 'ta' : hasTe ? 'te' : 'hi';
    return { language: primary, hint: 'mixed', confidence: 0.7, explicitlyRequested: false };
  }
  if (hasTa) return { language: 'ta', hint: 'ta', confidence: 0.95, explicitlyRequested: false };
  if (hasTe) return { language: 'te', hint: 'te', confidence: 0.95, explicitlyRequested: false };
  if (hasHi) return { language: 'hi', hint: 'hi', confidence: 0.95, explicitlyRequested: false };

  const lower = rawText.toLowerCase();
  const tokens = new Set(lower.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean));
  const taHits = TANGLISH_KEYWORDS.filter((k) => tokens.has(k)).length;
  const hiHits = HINGLISH_KEYWORDS.filter((k) => tokens.has(k)).length;
  const teHits = TELUGISH_KEYWORDS.filter((k) => tokens.has(k)).length;

  if (taHits > 0 && taHits >= hiHits && taHits >= teHits) {
    return { language: 'ta', hint: 'tanglish', confidence: 0.65, explicitlyRequested: false };
  }
  if (hiHits > 0 && hiHits >= taHits && hiHits >= teHits) {
    return { language: 'hi', hint: 'hinglish', confidence: 0.65, explicitlyRequested: false };
  }
  if (teHits > 0 && teHits >= taHits && teHits >= hiHits) {
    return { language: 'te', hint: 'telugish', confidence: 0.65, explicitlyRequested: false };
  }

  return { language: 'en', hint: 'en', confidence: 0.9, explicitlyRequested: false };
}

/**
 * Extracts INR maximum budget across English, Tamil, Telugu, Hindi, and transliterated phrasing.
 * Masks photo counts and dimensions so they are never misread as monetary values.
 */
export function extractMultilingualMaxBudget(rawText: string): number | undefined {
  const normalized = normalizeNativeNumerals(rawText)
    .toLowerCase()
    .replace(/\b\d{1,2}\s*[x×]\s*\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,4}\s+(?:photos?|புகைப்படங்கள்|ఫోటోలు|फोटो)\b/gi, ' ');

  const match = normalized.match(
    /(?:under|below|within|₹|rs\.?)\s*(\d[\d,]*)\b|\b(\d[\d,]*)\s*(?:rupees?|inr|rupai|rupaye|ரூபாய்க்குள்|ரூபாய்|రూపాయలలో|రూపాయలు|रुपये|रुपए)/i,
  );
  const token = match?.[1] ?? match?.[2];
  if (!token) return undefined;
  const value = Math.round(Number(token.replace(/,/g, '')));
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000) return undefined;
  return value;
}

export type LocalizedTemplateKey =
  | 'greeting'
  | 'auth_required'
  | 'db_unavailable'
  | 'quota_exhausted'
  | 'no_match'
  | 'general_error';

const TEMPLATES: Record<ChatbotLanguage, Record<LocalizedTemplateKey, string>> = {
  en: {
    greeting:
      'Hello! Welcome to Mindful Photography. I can help with products, orders, photo uploads, or support.',
    auth_required:
      'Please sign in with your Customer account to access this private information.',
    db_unavailable:
      'This information is temporarily unavailable from our database. I cannot provide unverified details.',
    quota_exhausted:
      'Our AI assistant has reached its temporary free-tier limit. Please try again later.',
    no_match: 'No matching verified items were found for your request.',
    general_error: 'I could not process that request right now. Please try again shortly.',
  },
  ta: {
    greeting:
      'வணக்கம்! Mindful Photography-க்கு வரவேற்கிறோம். பொருட்கள், ஆர்டர்கள், புகைப்பட பதிவேற்றம் அல்லது உதவிக்கு கேளுங்கள்.',
    auth_required:
      'இந்த தனிப்பட்ட தகவலைப் பார்க்க உங்கள் Customer கணக்கில் உள்நுழையவும்.',
    db_unavailable:
      'இந்த தகவல் தற்போது தரவுத்தளத்தில் கிடைக்கவில்லை. சரிபார்க்கப்படாத விவரங்களை வழங்க முடியாது.',
    quota_exhausted:
      'AI உதவியாளர் தற்காலிக வரம்பை எட்டிவிட்டது. பிறகு மீண்டும் முயற்சிக்கவும்.',
    no_match: 'உங்கள் கோரிக்கைக்குப் பொருந்தும் சரிபார்க்கப்பட்ட பொருட்கள் எதுவும் கிடைக்கவில்லை.',
    general_error: 'தற்போது உங்கள் கோரிக்கையை செயல்படுத்த முடியவில்லை. சிறிது நேரம் கழித்து முயற்சிக்கவும்.',
  },
  te: {
    greeting:
      'నమస్కారం! Mindful Photography కు స్వాగతం. ఉత్పత్తులు, ఆర్డర్లు, ఫోటో అప్‌లోడ్ లేదా సహాయం కోసం అడగండి.',
    auth_required:
      'ఈ వ్యక్తిగత సమాచారం చూడటానికి దయచేసి మీ Customer ఖాతాలో సైన్ ఇన్ చేయండి.',
    db_unavailable:
      'ఈ సమాచారం ప్రస్తుతం డేటాబేస్ నుండి అందుబాటులో లేదు. నిర్ధారించని వివరాలను ఇవ్వలేము.',
    quota_exhausted:
      'AI అసిస్టెంట్ తాత్కాలిక పరిమితిని చేరుకుంది. దయచేసి తర్వాత మళ్లీ ప్రయత్నించండి.',
    no_match: 'మీ అభ్యర్థనకు సరిపోయే నిర్ధారిత అంశాలు కనుగొనబడలేదు.',
    general_error: 'ప్రస్తుతం మీ అభ్యర్థనను ప్రాసెస్ చేయలేకపోయాము. కొద్దిసేపటి తర్వాత ప్రయత్నించండి.',
  },
  hi: {
    greeting:
      'नमस्ते! Mindful Photography में आपका स्वागत है। उत्पादों, ऑर्डर, फोटो अपलोड या सहायता के लिए पूछें।',
    auth_required:
      'इस निजी जानकारी को देखने के लिए कृपया अपने Customer खाते में साइन इन करें।',
    db_unavailable:
      'यह जानकारी अभी डेटाबेस से उपलब्ध नहीं है। मैं असत्यापित विवरण नहीं दे सकता।',
    quota_exhausted:
      'AI सहायक की अस्थायी मुफ्त सीमा समाप्त हो गई है। कृपया बाद में पुनः प्रयास करें।',
    no_match: 'आपके अनुरोध के लिए कोई सत्यापित आइटम नहीं मिला।',
    general_error: 'अभी आपका अनुरोध संसाधित नहीं किया जा सका। कृपया थोड़ी देर में पुनः प्रयास करें।',
  },
};

export function getLocalizedTemplate(
  language: ChatbotLanguage,
  key: LocalizedTemplateKey,
): string {
  return TEMPLATES[language][key];
}
