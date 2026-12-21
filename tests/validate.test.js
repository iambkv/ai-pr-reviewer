import { describe, it, expect } from 'vitest';
import { parseReviewResponse, validateFindings, ReviewParseError } from '../reviewer/validate.js';

const files = [{ filename: 'src/coupon.js', addedLines: new Set([3, 4, 10]) }];

function finding(overrides = {}) {
  return {
    category: 'Bug',
    severity: 'High',
    file: 'src/coupon.js',
    line: 3,
    description: 'Percent is never validated before use.',
    suggestedFix: 'Reject values outside 0-100.',
    confidence: 'high',
    ...overrides,
  };
}

describe('parseReviewResponse', () => {
  it('parses plain JSON', () => {
    const result = parseReviewResponse('{"summary":"ok","findings":[]}');
    expect(result).toEqual({ summary: 'ok', findings: [] });
  });

  it('parses JSON wrapped in a code fence', () => {
    const result = parseReviewResponse('```json\n{"summary":"ok","findings":[]}\n```');
    expect(result.findings).toEqual([]);
  });

  it('throws on text that is not JSON', () => {
    expect(() => parseReviewResponse('Looks good to me!')).toThrow(ReviewParseError);
  });

  it('throws when findings is missing', () => {
    expect(() => parseReviewResponse('{"summary":"x"}')).toThrow(/findings/);
  });
});

describe('validateFindings', () => {
  it('accepts a valid finding and normalizes casing', () => {
    const { findings } = validateFindings([finding({ severity: 'high', category: 'bug' })], files);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'High', category: 'Bug', line: 3 });
  });

  it('rejects files that are not in the diff', () => {
    const { findings, rejected } = validateFindings([finding({ file: 'src/invented.js' })], files);
    expect(findings).toEqual([]);
    expect(rejected[0].reason).toMatch(/not part of the reviewed diff/);
  });

  it('rejects line numbers that are not added lines', () => {
    const { findings, rejected } = validateFindings([finding({ line: 99 }), finding({ line: 2 })], files);
    expect(findings).toEqual([]);
    expect(rejected).toHaveLength(2);
  });

  it('rejects unknown categories and severities', () => {
    const { findings } = validateFindings(
      [finding({ category: 'Style' }), finding({ severity: 'Urgent' })],
      files
    );
    expect(findings).toEqual([]);
  });

  it('rejects findings without a description or fix', () => {
    const { findings } = validateFindings(
      [finding({ description: '' }), finding({ suggestedFix: undefined })],
      files
    );
    expect(findings).toEqual([]);
  });

  it('drops low confidence findings as speculative', () => {
    const { findings, rejected } = validateFindings([finding({ confidence: 'low' })], files);
    expect(findings).toEqual([]);
    expect(rejected[0].reason).toMatch(/speculative/);
  });

  it('removes duplicates for the same file, line and category', () => {
    const { findings, rejected } = validateFindings(
      [finding(), finding({ description: 'Same problem, worded differently.' })],
      files
    );
    expect(findings).toHaveLength(1);
    expect(rejected[0].reason).toBe('duplicate finding');
  });

  it('sorts the most severe findings first', () => {
    const { findings } = validateFindings(
      [
        finding({ severity: 'Low', line: 3 }),
        finding({ severity: 'Critical', line: 4 }),
        finding({ severity: 'Medium', line: 10 }),
      ],
      files
    );
    expect(findings.map((item) => item.severity)).toEqual(['Critical', 'Medium', 'Low']);
  });

  it('does not crash on non-object findings', () => {
    const { findings, rejected } = validateFindings([null, 'oops'], files);
    expect(findings).toEqual([]);
    expect(rejected).toHaveLength(2);
  });
});
