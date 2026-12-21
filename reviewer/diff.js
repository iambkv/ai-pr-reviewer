const IGNORED_FILE_PATTERNS = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)yarn\.lock$/,
  /(^|\/)pnpm-lock\.yaml$/,
  /(^|\/)dist\//,
  /\.min\.(js|css)$/,
  /\.(png|jpe?g|gif|svg|ico|pdf|woff2?)$/i,
];

export function parsePatch(patch) {
  const lines = [];
  let newLine = 0;

  for (const raw of patch.split('\n')) {
    const hunkHeader = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkHeader) {
      newLine = Number(hunkHeader[1]);
      continue;
    }
    if (raw === '' || raw.startsWith('\\')) continue; // "\ No newline at end of file"

    const text = raw.slice(1);
    if (raw.startsWith('+')) {
      lines.push({ type: 'added', line: newLine, text });
      newLine++;
    } else if (raw.startsWith('-')) {
      lines.push({ type: 'removed', line: null, text });
    } else {
      lines.push({ type: 'context', line: newLine, text });
      newLine++;
    }
  }
  return lines;
}

function renderLine({ type, line, text }) {
  if (type === 'removed') return `      - ${text}`;
  const marker = type === 'added' ? '+' : ' ';
  return `${String(line).padStart(5)} ${marker} ${text}`;
}

export function prepareFiles(changedFiles, { maxFiles, maxDiffChars }) {
  const files = [];
  const skipped = [];
  let remainingChars = maxDiffChars;

  for (const file of changedFiles) {
    const { filename, status, patch } = file;

    if (status === 'removed') {
      skipped.push({ filename, reason: 'file was deleted' });
    } else if (IGNORED_FILE_PATTERNS.some((pattern) => pattern.test(filename))) {
      skipped.push({ filename, reason: 'generated or non-code file' });
    } else if (!patch) {
      skipped.push({ filename, reason: 'no patch available (binary or too large)' });
    } else if (files.length >= maxFiles) {
      skipped.push({ filename, reason: `more than ${maxFiles} files in this PR` });
    } else if (remainingChars <= 0) {
      skipped.push({ filename, reason: 'diff size limit reached' });
    } else {
      const reviewFile = buildReviewFile(filename, patch, remainingChars);
      remainingChars -= reviewFile.diffText.length;
      files.push(reviewFile);
      if (reviewFile.truncated) {
        skipped.push({ filename, reason: 'only the first part of the diff was reviewed' });
      }
    }
  }

  return { files, skipped };
}

function buildReviewFile(filename, patch, charBudget) {
  const parsed = parsePatch(patch);
  const renderedLines = [];
  const addedLines = new Set();
  let usedChars = 0;
  let truncated = false;

  for (const entry of parsed) {
    const rendered = renderLine(entry);
    if (usedChars + rendered.length + 1 > charBudget) {
      truncated = true;
      break;
    }
    renderedLines.push(rendered);
    usedChars += rendered.length + 1;
    if (entry.type === 'added') addedLines.add(entry.line);
  }

  return { filename, diffText: renderedLines.join('\n'), addedLines, truncated };
}
