import { describe, it, expect } from 'vitest';
import { formatReviewComment, reviewMarker } from '../reviewer/format.js';

const sha = 'abcdef1234567890';

describe('formatReviewComment', () => {
  it('shows severity, category, file, line and suggested fix', () => {
    const comment = formatReviewComment({
      summary: 'Adds coupons.',
      sha,
      findings: [
        {
          category: 'Security',
          severity: 'Critical',
          file: 'src/CouponForm.jsx',
          line: 12,
          description: 'User input is rendered as HTML.',
          suggestedFix: 'Render it as plain text.',
        },
      ],
    });
    expect(comment).toContain('Critical');
    expect(comment).toContain('Security');
    expect(comment).toContain('`src/CouponForm.jsx` (line 12)');
    expect(comment).toContain('**Suggested fix:** Render it as plain text.');
    expect(comment).toContain('Adds coupons.');
  });

  it('includes the commit marker used to prevent duplicates', () => {
    const comment = formatReviewComment({ summary: '', findings: [], sha });
    expect(comment).toContain(reviewMarker(sha));
  });

  it('says so when no issues are found', () => {
    const comment = formatReviewComment({ summary: 'Small change.', findings: [], sha });
    expect(comment).toContain('No issues found');
    expect(comment).not.toContain('**Findings:**');
  });

  it('lists skipped files', () => {
    const comment = formatReviewComment({
      summary: '',
      findings: [],
      sha,
      skipped: [{ filename: 'big.js', reason: 'diff size limit reached' }],
    });
    expect(comment).toContain('`big.js`: diff size limit reached');
  });
});
