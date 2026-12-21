import { describe, it, expect } from 'vitest';
import { loadConfig, ConfigError } from '../reviewer/config.js';

const validEnv = {
  GITHUB_TOKEN: 'gh-token',
  GITHUB_REPOSITORY: 'me/demo',
  PR_NUMBER: '5',
  LLM_API_KEY: 'llm-key',
};

describe('loadConfig', () => {
  it('reads values and applies defaults', () => {
    const config = loadConfig(validEnv);
    expect(config).toMatchObject({ owner: 'me', repo: 'demo', pullNumber: 5, maxFiles: 30, dryRun: false });
    expect(config.llmBaseUrl).toBe('https://api.openai.com/v1');
  });

  it('treats empty optional values as unset', () => {
    const config = loadConfig({ ...validEnv, LLM_BASE_URL: '', LLM_MODEL: '' });
    expect(config.llmModel).toBe('gpt-4o-mini');
  });

  it('lists every missing variable', () => {
    expect(() => loadConfig({})).toThrow(/GITHUB_TOKEN, GITHUB_REPOSITORY, PR_NUMBER, LLM_API_KEY/);
  });

  it('rejects a malformed repository or PR number', () => {
    expect(() => loadConfig({ ...validEnv, GITHUB_REPOSITORY: 'justname' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...validEnv, PR_NUMBER: 'abc' })).toThrow(/PR_NUMBER/);
  });
});
