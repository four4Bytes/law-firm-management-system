# Deployment

## Release Workflow

The project uses **CalVer** (Calendar Versioning) with automatic tagging on every merge to `main`.

### Version Format

```
v{YYYY}.{MM}.{DD}.{PATCH}
```

- `YYYY` - 4-digit year, `MM` - 2-digit month, `DD` - 2-digit day
- `PATCH` - zero-based increment for the day (resets daily)

Examples: `v2026.07.12.0`, `v2026.07.12.1`, `v2026.08.01.0`

### Branching Flow

```
dev  ──(work)──>  dev ──(PR)──> main ──(merge)──> auto-tag + GitHub Release
                                                      └── Docker build & push to GHCR
```

1. Work is committed to `dev` (or feature branches off `dev`).
2. When ready, open a pull request from `dev` → `main`.
3. On merge to `main`, CI runs (`build` → `validate` → `test`).
4. If CI passes, a **CalVer tag** is created and a **GitHub Release** is published with auto-generated release notes.
5. A Docker image is built and pushed to **GitHub Container Registry** with the CalVer tag and `latest`.

### Cutting a Release

```bash
# 1. Ensure dev is up to date and clean
git checkout dev && git pull

# 2. Merge into main
git checkout main && git merge dev
git push origin main    # triggers CI + auto-release

# 3. Verify the release on GitHub
```

### Manual Trigger

From the GitHub Actions tab:

1. **Actions** → **CI & Release**
2. Click **Run workflow**
3. Select branch `main` and run

## CI & GitHub Actions

All automation lives in `.github/`. Workflows key off the `dev` → `main` pull flow: pull requests run the checks, pushes to `main` additionally release and push the Docker image.

### Workflow files

| File             | Purpose                             | Triggers                                                                   |
| ---------------- | ----------------------------------- | -------------------------------------------------------------------------- |
| `ci-release.yml` | Checks, CalVer release, Docker push | Push to `main` or `dev`, PR to `main` or `dev`, manual `workflow_dispatch` |
| `codeql.yml`     | CodeQL security scanning            | Push / PR to `main` or `dev`, scheduled weekly (Wed 12:17 UTC)             |
| `labeler.yml`    | Auto-label PRs from branch prefixes | Pull request opened / synchronized / reopened (`pull_request_target`)      |

### PR labeling & release notes

`.github/labeler.yml` maps branch prefixes to PR labels:

| Branch prefix          | Labels          |
| ---------------------- | --------------- |
| `feat/`, `feature/`    | `feature`       |
| `fix/`, `bugfix/`      | `bug`, `fix`    |
| `chore/`               | `chore`         |
| `ci/`                  | `ci`            |
| `refactor/`            | `refactor`      |
| `docs/`, `doc/`        | `documentation` |
| `deps/`, `dependabot/` | `dependencies`  |

These labels select the release-notes categories in `.github/release.yml`: `New Features`, `Bug Fixes`, `Maintenance & CI`, `Documentation Updates`, `Dependency Updates`, `Other Changes`.

Dependabot (`.github/dependabot.yml`) opens weekly npm dependency PRs against **`dev`**, so they are labeled `dependencies` automatically.

### CI & Release pipeline (`ci-release.yml`)

On every push to `main` or `dev`, the **`ci`** stage runs; **`release`** → **`docker`** run only on pushes to `main` (PRs run `ci` only). A failing check blocks merging. Concurrency cancels prior runs on the same ref except `main`.

**`ci`** - `ubuntu-latest`: Node 22 via `pnpm/action-setup` + `setup-node` (pnpm cache), `pnpm install --frozen-lockfile`, then `pnpm build` → `pnpm validate` → `pnpm test` (ESLint and Next.js build caches are persisted between runs).

**`release`** - push to `main` only (non-PR, `workflow_dispatch` allowed), requires `ci`; authenticated via a dedicated GitHub App using the `RELEASE_APP_ID` / `RELEASE_APP_PRIVATE_KEY` secrets (elevates to `contents: write`):

1. Computes the next CalVer tag `v{YYYY}.{MM}.{DD}.{PATCH}` (increments same-day tags, skips if the tag already exists).
2. Generates the changelog from PRs merged into **`main`** (`generate-notes` with `target_commitish="main"` + `previous_tag_name`, categories from `.github/release.yml` excluding `skip-changelog`; header is prepended in the workflow since `release.yml` `header` is unsupported).
3. Creates the GitHub Release tagged with the CalVer, targeting the `main` HEAD (tag-only, no `package.json` commit).

**`docker`** - push to `main` only, requires `release`: builds from the root `Dockerfile` with `NEXT_PUBLIC_APP_VERSION` = CalVer version and pushes `ghcr.io/four4bytes/law-firm-management-system` under the **CalVer tag** and **`latest`** (GHCR auth via the automatic `GITHUB_TOKEN`, `packages: write`). See [Docker Image](#docker-image).

### Required repository secrets

| Secret                    | Used by   | Purpose                                                         |
| ------------------------- | --------- | --------------------------------------------------------------- |
| `RELEASE_APP_ID`          | `release` | GitHub App ID issuing the bot token for release writes          |
| `RELEASE_APP_PRIVATE_KEY` | `release` | GitHub App PEM private key for the bot token                    |
| `GITHUB_TOKEN`            | all       | Automatic token (perms per job: `packages: write` for `docker`) |

## Auto-Review (CodeRabbit)

Every PR targeting `dev` or `main` is automatically reviewed by [CodeRabbit](https://coderabbit.ai).

- Checks for logic errors, security issues, test gaps, and style violations.
- Reviews are posted as PR comments within minutes of opening.
- Address CodeRabbit findings before requesting a human review.

No local configuration - enabled at the GitHub organization level.

## Docker Image

The project builds and publishes a Docker image automatically on every push to `main` as part of the CI & Release workflow.

### Registry

```
ghcr.io/four4bytes/law-firm-management-system
```

| Tag          | Example         | Description                     |
| ------------ | --------------- | ------------------------------- |
| **CalVer**   | `v2026.07.20.0` | Matches the GitHub Release tag  |
| **`latest`** | `latest`        | Points to the most recent build |

### Pulling the image

The package is **public**:

```bash
docker pull ghcr.io/four4bytes/law-firm-management-system:latest
```

### Build

The Docker image is built using the `Dockerfile` at the project root. The `NEXT_PUBLIC_APP_VERSION` build arg is automatically set by CI to the CalVer version (from `needs.release.outputs.version`, without the `v` prefix).

To build locally for testing:

```bash
docker build -t law-firm:latest .
```

### Local pull authentication (optional)

If you need to pull a private image or push to GHCR locally, authenticate using a [GitHub personal access token](https://github.com/settings/tokens) with `read:packages` / `write:packages` scope:

```bash
echo "<token>" | docker login ghcr.io -u <username> --password-stdin
```

### Production Stack

```bash
just prod-up       # Build and start production containers
just prod-down     # Stop production containers
just prod-reset    # Hard reset
```

Uses `docker-compose.prod.yml` with `.env.prod` environment variables.

## Vercel deployment

Set `NEXT_PUBLIC_APP_VERSION` in the Vercel project dashboard to override the build-time version.
Resolution order: [App version](./architecture.md#app-version).

## Storage Encryption

Object storage is encrypted **at rest** using SeaweedFS Server-Side Encryption (SSE-S3) with a single key-encryption key. This is transparent to the application - the app uploads via presigned `PutObject` URLs and never sets encryption headers; SeaweedFS encrypts each object on write.

### Configuration

Set these in `.env.dev` / `.env.prod` **before** running `just dev-up` / `just prod-up`:

```bash
SEAWEEDFS_SSE_KEK=<64-character-hex-key>          # Stable 256-bit SSE-S3 KEK
```

Generate the key:

```bash
openssl rand -hex 32     # → outputs a 64-character hex string
```

**Use a different key per environment** (dev vs prod) and store it in a secrets manager. Do not commit it. Losing the key means permanent loss of all stored documents.

The SeaweedFS service receives the KEK through `WEED_S3_SSE_KEK`. The `createbuckets` init container uses the AWS CLI against SeaweedFS to declare the bucket's default SSE-S3 rule.

### Verification

```bash
aws --endpoint-url http://localhost:9000 s3api get-bucket-encryption --bucket law-firm-files
aws --endpoint-url http://localhost:9000 s3api head-object --bucket law-firm-files --key OBJECT_KEY
```

## Scheduled reminders

Behavior (recipients, windows, claim/suppress, retention) is in
[Notifications & Reminders](./notifications.md) §5. Environment variables are in
[Getting Started](./getting-started.md#environment-variables-env).

Docker and self-hosted deployments use `node-cron` in `src/instrumentation.ts`. Vercel uses the
`vercel.json` crons config and sends `GET /api/cron/reminders` with
`Authorization: Bearer <CRON_SECRET>`. Add `CRON_SECRET` (generate it with `openssl rand -hex 32`)
in the Vercel dashboard, then deploy with `vercel --prod`.

Vercel interprets cron schedules as UTC. Convert the app-timezone trigger to UTC in `vercel.json`;
the self-hosted `node-cron` uses `0 0 * * *` with `timezone: getAppTimeZone()`. Changing
`APP_TIMEZONE` requires editing `vercel.json` and redeploying. `vercel.json` cannot hold comments,
so the conversion is recorded here:

| Job          | Local time (`Asia/Manila`) | `vercel.json` expression | UTC instant    |
| ------------ | -------------------------- | ------------------------ | -------------- |
| `reminders`  | 00:00 daily                | `0 16 * * *`             | 16:00 daily    |
| `storage-gc` | 03:00 Sunday               | `0 19 * * 6`             | 19:00 Saturday |

See [Dates & timezones](./dates-and-timezones.md) for the general rule.

## Storage Garbage Collection Sweep

The storage GC job deletes orphaned S3 objects that no longer reference a `Document` row in the database. It is invoked via `GET /api/cron/storage-gc` and uses the same `CRON_SECRET` bearer authentication as the reminders cron.

Vercel uses the `vercel.json` cron below; it calls `GET /api/cron/storage-gc` with `CRON_SECRET`
bearer authentication, the same secret as the reminders cron. Docker and self-hosted deployments run
the sweep in-process via `node-cron` in `src/instrumentation.ts` (`STORAGE_GC_CRON_SCHEDULE`, default
`0 3 * * 0` in the app timezone). Do not also schedule the HTTP endpoint on those deployments.

### Setting up with Vercel Cron Jobs

Add the storage-gc path to your `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/reminders",
      "schedule": "0 16 * * *"
    },
    {
      "path": "/api/cron/storage-gc",
      "schedule": "0 19 * * 6"
    }
  ]
}
```

The example above runs the GC sweep weekly on **Sunday at 03:00 `Asia/Manila`** - 19:00 UTC on Saturday, after the daily reminders job. Adjust the schedule to suit your retention needs, keeping the UTC conversion in mind.

### Manual invocation

The endpoint is also available for a one-off sweep. Use this only for manual runs; self-hosted
deployments already have the in-process schedule above.

```bash
curl --fail --silent --show-error -H "Authorization: Bearer ${CRON_SECRET}" https://your-domain/api/cron/storage-gc
```
