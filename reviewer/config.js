export class ConfigError extends Error {}

function readNumber(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new ConfigError(`${name} must be a positive integer, got "${value}"`);
  }
  return number;
}

export function loadConfig(env = process.env) {
  const missing = ['GITHUB_TOKEN', 'GITHUB_REPOSITORY', 'PR_NUMBER', 'LLM_API_KEY'].filter(
    (name) => !env[name]
  );
  if (missing.length > 0) {
    throw new ConfigError(`Missing environment variables: ${missing.join(', ')}`);
  }

  const [owner, repo, ...extra] = env.GITHUB_REPOSITORY.split('/');
  if (!owner || !repo || extra.length > 0) {
    throw new ConfigError('GITHUB_REPOSITORY must look like "owner/repo"');
  }

  return {
    githubToken: env.GITHUB_TOKEN,
    owner,
    repo,
    pullNumber: readNumber(env.PR_NUMBER, undefined, 'PR_NUMBER'),
    llmApiKey: env.LLM_API_KEY,
    llmBaseUrl: (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    llmModel: env.LLM_MODEL || 'gpt-4o-mini',
    maxFiles: readNumber(env.MAX_FILES, 30, 'MAX_FILES'),
    maxDiffChars: readNumber(env.MAX_DIFF_CHARS, 60000, 'MAX_DIFF_CHARS'),
    dryRun: env.DRY_RUN === 'true',
  };
}
