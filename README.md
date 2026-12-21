# AI-Powered GitHub PR Reviewer

A small React app (the "base project") plus a Node.js tool that reviews GitHub pull requests with an LLM and posts the result as a PR comment. A GitHub Actions workflow runs the reviewer on every PR.

## Problem statement

Code review is slow, and simple problems (missing validation, missing tests, obvious security mistakes) often reach human reviewers. This tool gives a first-pass review automatically:

1. It fetches the PR diff from GitHub.
2. It asks an LLM to look for bugs, security issues, code quality problems and missing tests.
3. It validates the answer (real files, real changed lines, no duplicates, no guesses).
4. It posts one structured comment on the PR.

## Tech stack

- React 19 + Vite (JavaScript / JSX), base app
- Node.js 20.6+ (JavaScript, ES modules), reviewer
- GitHub REST API through `@octokit/rest`
- Any OpenAI-compatible chat completions API (called with plain `fetch`)
- GitHub Actions
- Vitest, tests

## Project structure

```
.github/workflows/ai-pr-review.yml   GitHub Actions workflow
reviewer/
  index.js      entry point, runs the steps in order
  config.js     reads and validates environment variables
  github.js     Octokit calls: PR info, changed files, comments
  diff.js       parses patches, tracks line numbers, applies size limits
  llm.js        prompt and LLM API call
  validate.js   parses and validates the LLM answer
  format.js     builds the Markdown PR comment
src/            React app (Mini Cart)
tests/          Vitest tests
.env.example    environment variable template
```

## Installation

```bash
npm install
cp .env.example .env   # then fill in the values (Windows: copy .env.example .env)
```

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `GITHUB_TOKEN` | yes | Token that can read the PR and comment on it |
| `GITHUB_REPOSITORY` | yes | `owner/repo` |
| `PR_NUMBER` | yes | Pull request number |
| `LLM_API_KEY` | yes | API key for the LLM provider |
| `LLM_BASE_URL` | no | Default `https://api.openai.com/v1`. Any OpenAI-compatible endpoint works |
| `LLM_MODEL` | no | Default `gpt-4o-mini` |
| `MAX_FILES` | no | Max files sent to the LLM (default 30) |
| `MAX_DIFF_CHARS` | no | Max diff characters sent to the LLM (default 60000) |
| `DRY_RUN` | no | `true` prints the comment instead of posting it |

`.env` is git-ignored. Never commit real keys.

## Run the React app

```bash
npm run dev      # http://localhost:5173
npm run build
```

## Run the reviewer locally

Fill in `.env`, then try a dry run first (nothing is posted):

```bash
# set DRY_RUN=true in .env
npm run review
```

Set `DRY_RUN=false` to post the comment for real.

## GitHub API configuration

- The reviewer uses `pulls.get`, `pulls.listFiles` (paginated), `issues.listComments` and `issues.createComment`.
- Local use: create a fine-grained personal access token for the repository with **Pull requests: Read and write** and **Contents: Read**.
- In GitHub Actions the built-in `GITHUB_TOKEN` is used, no personal token needed.
- Large PRs: files without a patch (binary or very large), lock files and generated files are skipped. Files beyond `MAX_FILES` or `MAX_DIFF_CHARS` are skipped or truncated, and the comment lists what was not reviewed.
- API errors (401, 403, 404) are turned into readable messages and the run exits with a non-zero code.

## How the review is validated

The model is asked for JSON with `category`, `severity`, `file`, `line`, `description`, `suggestedFix` and `confidence`. Before posting, each finding is dropped if:

- the category or severity is not one of the allowed values
- the file is not in the reviewed diff
- the line is not an added line that was actually sent to the model
- the description or fix is empty
- the model marked it `low` confidence
- it duplicates another finding (same file, line and category)

The comment contains a hidden marker with the commit SHA. If a comment with that marker exists, the reviewer exits without calling the LLM, so one commit gets one review.

## GitHub Actions configuration

Workflow: `.github/workflows/ai-pr-review.yml`. It runs on `pull_request` (`opened`, `synchronize`, `reopened`), sets up Node 22, runs `npm ci` and then `node reviewer/index.js`.

Setup in the GitHub repository:

1. **Settings → Secrets and variables → Actions → New repository secret**: add `LLM_API_KEY`.
2. Optional, under the **Variables** tab: `LLM_BASE_URL` and `LLM_MODEL`.
3. **Settings → Actions → General → Workflow permissions**: the workflow requests its own permissions, so the default is fine.

Security choices:

- Permissions are limited to `contents: read` and `pull-requests: write`.
- The trigger is `pull_request`, not `pull_request_target`, so code from a fork never runs with secrets.
- PRs from forks are skipped (GitHub does not give them secrets anyway).
- `GITHUB_TOKEN` and `LLM_API_KEY` come from GitHub Secrets and are never printed.
- Concurrent runs for the same PR are cancelled, and the job has a 10 minute timeout.

Note: because the workflow runs the reviewer from the PR branch, only open PRs from branches in this repository that you trust.

## Run the tests

```bash
npm test
```

Tests cover diff parsing, AI response validation, comment formatting, config and error handling for the GitHub and LLM calls. All external calls are mocked, so no API keys are needed.

## Create and demonstrate the feature PR

The `main` branch contains the base app and the reviewer. The branch `feature/coupon-discount` adds a coupon module (`src/coupon.js`, `src/CouponForm.jsx`) with a few intentional problems: missing input validation, unsafe rendering of user input, and no tests.

```bash
git push -u origin main
git push -u origin feature/coupon-discount
```

Then open a pull request from `feature/coupon-discount` into `main` on GitHub. The workflow starts automatically and the review appears as a PR comment after about a minute. Pushing a new commit to the branch triggers a new review for that commit.

## Example review comment

The comment below is an illustrative example of the format. Real output depends on the model.

> ## 🤖 AI Code Review
>
> Reviewed commit `a1b2c3d`
>
> **Summary:** Adds coupon discounts to the cart. The discount logic does not validate its input and the coupon form renders user text as HTML.
>
> **Findings:** 2
>
> #### 1. 🔴 Critical · Security
> **File:** `src/CouponForm.jsx` (line 25)
>
> The applied coupon code is typed by the user and rendered with `dangerouslySetInnerHTML`, which allows XSS.
>
> **Suggested fix:** Render the code as normal JSX text.
>
> #### 2. 🟠 High · Bug
> **File:** `src/coupon.js` (line 8)
>
> `percent` is not validated, so values above 100 or below 0 give a negative total or a price increase.
>
> **Suggested fix:** Throw or return the original total when `percent` is not a number between 0 and 100.
