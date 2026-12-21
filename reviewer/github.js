import { Octokit } from '@octokit/rest';
import { reviewMarker } from './format.js';

export class GitHubError extends Error {}

export function createGitHubClient(token) {
  return new Octokit({ auth: token });
}

async function callGitHub(action, request) {
  try {
    return await request();
  } catch (error) {
    const hints = {
      401: 'the token is invalid or expired',
      403: 'the token lacks permission or the rate limit was hit',
      404: 'the repository or PR was not found, or the token cannot see it',
    };
    const hint = hints[error.status] ?? error.message;
    throw new GitHubError(`GitHub: could not ${action} (${error.status ?? 'network'}): ${hint}`);
  }
}

export async function fetchPullRequest(octokit, { owner, repo, pullNumber }) {
  const { data } = await callGitHub('load the pull request', () =>
    octokit.rest.pulls.get({ owner, repo, pull_number: pullNumber })
  );
  return {
    title: data.title,
    description: data.body,
    headSha: data.head.sha,
    state: data.state,
  };
}

export async function fetchChangedFiles(octokit, { owner, repo, pullNumber }) {
  const files = await callGitHub('list the changed files', () =>
    octokit.paginate(octokit.rest.pulls.listFiles, {
      owner,
      repo,
      pull_number: pullNumber,
      per_page: 100,
    })
  );
  return files.map(({ filename, status, patch }) => ({ filename, status, patch }));
}

export async function hasReviewForCommit(octokit, { owner, repo, pullNumber }, sha) {
  const comments = await callGitHub('read existing comments', () =>
    octokit.paginate(octokit.rest.issues.listComments, {
      owner,
      repo,
      issue_number: pullNumber,
      per_page: 100,
    })
  );
  const marker = reviewMarker(sha);
  return comments.some((comment) => comment.body?.includes(marker));
}

export async function postComment(octokit, { owner, repo, pullNumber }, body) {
  const { data } = await callGitHub('post the review comment', () =>
    octokit.rest.issues.createComment({ owner, repo, issue_number: pullNumber, body })
  );
  return data.html_url;
}
