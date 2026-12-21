# AI PR Reviewer

Node.js script that reviews a GitHub pull request with an LLM and posts the review as a PR comment. It runs through GitHub Actions on every PR.

The React app (a small cart) is just a base project to open PRs against.

## Problem

Simple issues like missing validation or missing tests often get missed in review. This gives every PR a quick automated first pass for bugs, security issues, code quality and missing tests.

## Tech stack

React + Vite, Node.js, Octokit (GitHub REST API), OpenAI-compatible LLM API (Gemini used for the demo), GitHub Actions, Vitest.

## Structure

```
reviewer/       reviewer code (github, diff, llm, validate, format)
src/            React app
tests/          unit tests
.github/workflows/ai-pr-review.yml
```

## Setup

```bash
npm install
cp .env.example .env
```

Env variables (see `.env.example`):

- `GITHUB_TOKEN`, `GITHUB_REPOSITORY`, `PR_NUMBER`
- `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`
- `DRY_RUN=true` prints the comment instead of posting it

For Gemini:

```
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
LLM_MODEL=gemini-3.5-flash-lite
```

## Run

```bash
npm run dev      # React app on http://localhost:5173
npm run review   # run the reviewer locally
npm test         # unit tests (API calls are mocked)
```

For local runs, use a fine-grained GitHub token with Pull requests (read/write) and Contents (read) access.

## GitHub Actions

Runs on PR opened/updated. Add these in **Settings → Secrets and variables → Actions**:

- Secret: `LLM_API_KEY`
- Variables: `LLM_BASE_URL`, `LLM_MODEL`

`GITHUB_TOKEN` is provided by GitHub. The workflow uses `pull_request` (not `pull_request_target`), skips fork PRs and only has `contents: read` and `pull-requests: write` permissions.

## Notes

- Findings are validated before posting. Wrong files or lines, duplicates and low-confidence findings are dropped.
- Lock files, build output and binary files are skipped, and the diff size sent to the LLM is limited.
- One comment per commit. Re-runs on the same commit don't post again.

## Demo PR

`feature/coupon-discount` adds a coupon feature with a few issues on purpose: no input validation, user input rendered with `dangerouslySetInnerHTML`, and no tests. Open a PR from it into `master` and the review is posted as a comment.

## Example comment

> **AI Code Review**
>
> **Summary:** Adds coupon discounts. Input isn't validated and the coupon message is rendered as raw HTML.
>
> **1. Critical · Security**: `src/CouponForm.jsx` line 23
> User input goes into `dangerouslySetInnerHTML` (XSS).
> **Fix:** Render the message as plain JSX text.
>
> **2. High · Bug**: `src/coupon.js` line 12
> Unknown coupon gives `undefined` percent, so total becomes `NaN`.
> **Fix:** Validate the coupon and keep percent between 0 and 100.
