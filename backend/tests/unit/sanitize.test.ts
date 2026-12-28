import { describe, expect, it } from 'vitest';
import { sanitizeRequestId, sanitizeText } from '../../src/utils/sanitize';

describe('Input sanitization utilities', () => {
  it('strips ASCII control characters and trims text', () => {
    expect(sanitizeText('  Hello\u0000 World\u0007!  ')).toBe('Hello World!');
  });

  it('accepts valid X-Request-Id values', () => {
    expect(sanitizeRequestId('550e8400-e29b-41d4-a716-446655440000')).toBe(
      '550e8400-e29b-41d4-a716-446655440000',
    );
    expect(sanitizeRequestId('  req_abc.123-xyz  ')).toBe('req_abc.123-xyz');
  });

  it('rejects unsafe or oversized X-Request-Id values', () => {
    expect(sanitizeRequestId('bad\nid')).toBeNull();
    expect(sanitizeRequestId('bad id with spaces')).toBeNull();
    expect(sanitizeRequestId('<script>alert(1)</script>')).toBeNull();
    expect(sanitizeRequestId('')).toBeNull();
    expect(sanitizeRequestId('a'.repeat(129))).toBeNull();
    expect(sanitizeRequestId(undefined)).toBeNull();
  });
});
