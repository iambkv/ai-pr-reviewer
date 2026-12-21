import { describe, it, expect } from 'vitest';
import { parsePatch, prepareFiles } from '../reviewer/diff.js';

const patch = [
  '@@ -1,3 +1,4 @@',
  ' const a = 1;',
  '-const b = 2;',
  '+const b = 3;',
  '+const c = 4;',
  ' export { a };',
  '@@ -20,2 +21,3 @@ function later() {',
  ' keep();',
  '+added();',
  ' end();',
].join('\n');

const limits = { maxFiles: 10, maxDiffChars: 10000 };

describe('parsePatch', () => {
  it('numbers lines using the new file side of each hunk', () => {
    const added = parsePatch(patch).filter((line) => line.type === 'added');
    expect(added.map((line) => line.line)).toEqual([2, 3, 22]);
    expect(added[0].text).toBe('const b = 3;');
  });

  it('gives removed lines no line number', () => {
    const removed = parsePatch(patch).find((line) => line.type === 'removed');
    expect(removed.line).toBeNull();
  });

  it('ignores the "no newline" marker', () => {
    const lines = parsePatch('@@ -1 +1 @@\n+x\n\\ No newline at end of file');
    expect(lines).toHaveLength(1);
  });
});

describe('prepareFiles', () => {
  it('keeps added line numbers and renders numbered diff text', () => {
    const { files, skipped } = prepareFiles(
      [{ filename: 'src/a.js', status: 'modified', patch }],
      limits
    );
    expect(skipped).toEqual([]);
    expect([...files[0].addedLines]).toEqual([2, 3, 22]);
    expect(files[0].diffText).toContain('    3 + const c = 4;');
  });

  it('skips deleted, generated and patch-less files with a reason', () => {
    const { files, skipped } = prepareFiles(
      [
        { filename: 'old.js', status: 'removed', patch },
        { filename: 'package-lock.json', status: 'modified', patch },
        { filename: 'logo.bin', status: 'added', patch: undefined },
      ],
      limits
    );
    expect(files).toEqual([]);
    expect(skipped.map((file) => file.filename)).toEqual(['old.js', 'package-lock.json', 'logo.bin']);
  });

  it('stops at maxFiles', () => {
    const changed = ['a.js', 'b.js', 'c.js'].map((filename) => ({ filename, status: 'added', patch }));
    const { files, skipped } = prepareFiles(changed, { maxFiles: 2, maxDiffChars: 10000 });
    expect(files).toHaveLength(2);
    expect(skipped[0].filename).toBe('c.js');
  });

  it('truncates large diffs and only allows lines that were actually sent', () => {
    const { files, skipped } = prepareFiles(
      [{ filename: 'big.js', status: 'modified', patch }],
      { maxFiles: 10, maxDiffChars: 60 }
    );
    expect(files[0].truncated).toBe(true);
    expect(files[0].diffText.length).toBeLessThanOrEqual(60);
    expect(files[0].addedLines.has(22)).toBe(false);
    expect(skipped[0].reason).toMatch(/first part/);
  });
});
