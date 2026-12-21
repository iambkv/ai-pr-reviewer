import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildMessages, requestReview, LLMError } from '../reviewer/llm.js';

const options = { apiKey: 'test-key', baseUrl: 'https://llm.example.com/v1', model: 'test-model' };

function mockFetch(response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildMessages', () => {
  it('puts the file name and numbered diff in the user message', () => {
    const messages = buildMessages({
      title: 'Add coupons',
      description: null,
      files: [{ filename: 'src/coupon.js', diffText: '    1 + const x = 1;' }],
    });
    expect(messages[0].role).toBe('system');
    expect(messages[1].content).toContain('### File: src/coupon.js');
    expect(messages[1].content).toContain('PR description: (none)');
  });
});

describe('requestReview', () => {
  it('sends the key as a bearer token and returns the message content', async () => {
    const fetchMock = mockFetch(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"findings":[]}' } }] }))
    );

    const answer = await requestReview([{ role: 'user', content: 'hi' }], options);

    expect(answer).toBe('{"findings":[]}');
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://llm.example.com/v1/chat/completions');
    expect(request.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(request.body).model).toBe('test-model');
  });

  it('throws an LLMError with the status on API errors', async () => {
    mockFetch(new Response('rate limited', { status: 429 }));
    await expect(requestReview([], options)).rejects.toThrow(/429/);
  });

  it('throws when the response has no content', async () => {
    mockFetch(new Response(JSON.stringify({ choices: [] })));
    await expect(requestReview([], options)).rejects.toBeInstanceOf(LLMError);
  });

  it('wraps network failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('socket hang up')));
    await expect(requestReview([], options)).rejects.toThrow(/Could not reach the LLM API/);
  });
});
