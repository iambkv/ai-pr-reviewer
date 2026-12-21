export const CATEGORIES = ['Bug', 'Security', 'Code Quality', 'Missing Tests'];
export const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'];

export class ReviewParseError extends Error {}

function extractJson(text) {
  const trimmed = String(text ?? '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1] : trimmed;
}

export function parseReviewResponse(text) {
  let data;
  try {
    data = JSON.parse(extractJson(text));
  } catch {
    throw new ReviewParseError('LLM response was not valid JSON');
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.findings)) {
    throw new ReviewParseError('LLM response is missing a "findings" array');
  }
  return {
    summary: typeof data.summary === 'string' ? data.summary.trim() : '',
    findings: data.findings,
  };
}

function matchOption(value, options) {
  return options.find((option) => option.toLowerCase() === String(value).trim().toLowerCase());
}

export function validateFindings(rawFindings, files, { maxFindings = 15 } = {}) {
  const filesByName = new Map(files.map((file) => [file.filename, file]));
  const seen = new Set();
  const findings = [];
  const rejected = [];

  for (const raw of rawFindings) {
    const reason = rejectionReason(raw, filesByName);
    if (reason) {
      rejected.push({ finding: raw, reason });
      continue;
    }

    const finding = {
      category: matchOption(raw.category, CATEGORIES),
      severity: matchOption(raw.severity, SEVERITIES),
      file: raw.file,
      line: Number(raw.line),
      description: raw.description.trim(),
      suggestedFix: raw.suggestedFix.trim(),
    };

    const key = `${finding.file}:${finding.line}:${finding.category}`;
    if (seen.has(key)) {
      rejected.push({ finding: raw, reason: 'duplicate finding' });
      continue;
    }
    seen.add(key);
    findings.push(finding);
  }

  findings.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  if (findings.length > maxFindings) {
    rejected.push(
      ...findings.slice(maxFindings).map((finding) => ({ finding, reason: 'over finding limit' }))
    );
  }
  return { findings: findings.slice(0, maxFindings), rejected };
}

function rejectionReason(raw, filesByName) {
  if (!raw || typeof raw !== 'object') return 'finding is not an object';
  if (!matchOption(raw.category, CATEGORIES)) return `unknown category "${raw.category}"`;
  if (!matchOption(raw.severity, SEVERITIES)) return `unknown severity "${raw.severity}"`;

  const file = filesByName.get(raw.file);
  if (!file) return `file "${raw.file}" is not part of the reviewed diff`;
  if (!Number.isInteger(raw.line) || !file.addedLines.has(raw.line)) {
    return `line ${raw.line} is not an added line in ${raw.file}`;
  }

  if (typeof raw.description !== 'string' || raw.description.trim().length < 10) {
    return 'description is missing or too short';
  }
  if (typeof raw.suggestedFix !== 'string' || raw.suggestedFix.trim().length < 5) {
    return 'suggested fix is missing';
  }

  if (String(raw.confidence).toLowerCase() === 'low') return 'low confidence (speculative)';
  return null;
}
