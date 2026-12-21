import { loadConfig } from './config.js';
import {
  createGitHubClient,
  fetchPullRequest,
  fetchChangedFiles,
  hasReviewForCommit,
  postComment,
} from './github.js';
import { prepareFiles } from './diff.js';
import { buildMessages, requestReview } from './llm.js';
import { parseReviewResponse, validateFindings } from './validate.js';
import { formatReviewComment } from './format.js';

async function main() {
  const config = loadConfig();
  const octokit = createGitHubClient(config.githubToken);
  const pr = { owner: config.owner, repo: config.repo, pullNumber: config.pullNumber };

  const pullRequest = await fetchPullRequest(octokit, pr);
  console.log(`Reviewing PR #${pr.pullNumber}: ${pullRequest.title} (${pullRequest.headSha.slice(0, 7)})`);

  if (!config.dryRun && (await hasReviewForCommit(octokit, pr, pullRequest.headSha))) {
    console.log('A review for this commit already exists. Nothing to do.');
    return;
  }

  const changedFiles = await fetchChangedFiles(octokit, pr);
  const { files, skipped } = prepareFiles(changedFiles, config);
  console.log(`${changedFiles.length} changed files, ${files.length} sent for review.`);

  let summary = '';
  let findings = [];

  if (files.length === 0) {
    summary = 'No reviewable code changes were found in this pull request.';
  } else {
    const messages = buildMessages({
      title: pullRequest.title,
      description: pullRequest.description,
      files,
    });
    const answer = await requestReview(messages, {
      apiKey: config.llmApiKey,
      baseUrl: config.llmBaseUrl,
      model: config.llmModel,
    });

    const parsed = parseReviewResponse(answer);
    const result = validateFindings(parsed.findings, files);
    summary = parsed.summary;
    findings = result.findings;
    for (const { reason } of result.rejected) {
      console.log(`Dropped a finding: ${reason}`);
    }
  }

  const comment = formatReviewComment({ summary, findings, skipped, sha: pullRequest.headSha });

  if (config.dryRun) {
    console.log('\nDRY_RUN is on, not posting. Review comment:\n');
    console.log(comment);
    return;
  }

  const url = await postComment(octokit, pr, comment);
  console.log(`Review posted: ${url}`);
}

main().catch((error) => {
  console.error(`Review failed: ${error.message}`);
  process.exit(1);
});
