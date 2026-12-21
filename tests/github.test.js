import { describe, it, expect, vi } from 'vitest';
import {
  fetchPullRequest,
  fetchChangedFiles,
  hasReviewForCommit,
  postComment,
  GitHubError,
} from '../reviewer/github.js';
import { reviewMarker } from '../reviewer/format.js';

const pr = { owner: 'me', repo: 'demo', pullNumber: 7 };

function fakeOctokit(overrides = {}) {
  return {
    rest: {
      pulls: { get: vi.fn(), listFiles: 'listFiles' },
      issues: { listComments: 'listComments', createComment: vi.fn() },
    },
    paginate: vi.fn(),
    ...overrides,
  };
}

describe('fetchPullRequest', () => {
  it('returns the fields the reviewer needs', async () => {
    const octokit = fakeOctokit();
    octokit.rest.pulls.get.mockResolvedValue({
      data: { title: 'Add coupons', body: 'desc', state: 'open', head: { sha: 'abc123' } },
    });
    expect(await fetchPullRequest(octokit, pr)).toEqual({
      title: 'Add coupons',
      description: 'desc',
      state: 'open',
      headSha: 'abc123',
    });
  });

  it('explains a 404', async () => {
    const octokit = fakeOctokit();
    octokit.rest.pulls.get.mockRejectedValue(Object.assign(new Error('Not Found'), { status: 404 }));
    await expect(fetchPullRequest(octokit, pr)).rejects.toThrow(/not found/);
    await expect(fetchPullRequest(octokit, pr)).rejects.toBeInstanceOf(GitHubError);
  });
});

describe('fetchChangedFiles', () => {
  it('keeps only filename, status and patch', async () => {
    const octokit = fakeOctokit();
    octokit.paginate.mockResolvedValue([
      { filename: 'a.js', status: 'added', patch: '@@ -0,0 +1 @@\n+x', sha: 'ignored' },
    ]);
    expect(await fetchChangedFiles(octokit, pr)).toEqual([
      { filename: 'a.js', status: 'added', patch: '@@ -0,0 +1 @@\n+x' },
    ]);
  });

  it('reports a bad token on 401', async () => {
    const octokit = fakeOctokit();
    octokit.paginate.mockRejectedValue(Object.assign(new Error('Bad credentials'), { status: 401 }));
    await expect(fetchChangedFiles(octokit, pr)).rejects.toThrow(/token is invalid/);
  });
});

describe('duplicate prevention', () => {
  it('detects an existing review for the same commit', async () => {
    const octokit = fakeOctokit();
    octokit.paginate.mockResolvedValue([
      { body: 'unrelated comment' },
      { body: `${reviewMarker('abc123')}\n## AI Code Review` },
    ]);
    expect(await hasReviewForCommit(octokit, pr, 'abc123')).toBe(true);
  });

  it('does not treat a review of an older commit as a duplicate', async () => {
    const octokit = fakeOctokit();
    octokit.paginate.mockResolvedValue([{ body: reviewMarker('old000') }, { body: null }]);
    expect(await hasReviewForCommit(octokit, pr, 'abc123')).toBe(false);
  });
});

describe('postComment', () => {
  it('posts to the PR conversation and returns the comment url', async () => {
    const octokit = fakeOctokit();
    octokit.rest.issues.createComment.mockResolvedValue({ data: { html_url: 'https://github.com/c/1' } });
    const url = await postComment(octokit, pr, 'hello');
    expect(url).toBe('https://github.com/c/1');
    expect(octokit.rest.issues.createComment).toHaveBeenCalledWith({
      owner: 'me',
      repo: 'demo',
      issue_number: 7,
      body: 'hello',
    });
  });

  it('wraps permission errors', async () => {
    const octokit = fakeOctokit();
    octokit.rest.issues.createComment.mockRejectedValue(
      Object.assign(new Error('Forbidden'), { status: 403 })
    );
    await expect(postComment(octokit, pr, 'x')).rejects.toThrow(/permission/);
  });
});
