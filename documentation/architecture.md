# Architecture

## Tech stack

| Layer      | Technology                                     | Purpose                                                      |
| ---------- | ---------------------------------------------- | ------------------------------------------------------------ |
| Framework  | Next.js 16 (App Router), React 19 + Compiler   | File-based routing, server components, automatic memoization |
| Language   | TypeScript strict                              | `@/*` maps to `./src/*`                                      |
| Styling    | CSS Modules + `clsx` + `react-aria-components` | Scoped styles, accessible primitives                         |
| Icons      | `react-icons`                                  | Subpath imports (`react-icons/fa6`)                          |
| Data       | Prisma 7 + `@prisma/adapter-pg`                | Postgres; generated client at `src/generated/prisma/`        |
| Auth       | NextAuth v5 (JWT, Google OAuth, PrismaAdapter) | Sessions                                                     |
| Storage    | `@aws-sdk/client-s3`                           | S3-compatible storage via presigned URLs                     |
| Validation | Zod                                            | Boundary validation                                          |
| Quality    | ESLint (flat config), Prettier, Husky          | Formatting, linting, commit hooks                            |
| Testing    | Vitest, Playwright, Storybook 10               | Unit, browser, component development                         |
| Infra      | Docker Compose, Nix flake, just                | Local services, pinned toolchain, tasks                      |
| CI/CD      | GitHub Actions, Dependabot                     | Checks, CalVer release, Docker image                         |

## Directory layout

```
src/
├── app/
│   ├── (auth)/            # Login, deactivated notice, auth error
│   ├── (dashboard)/       # Authenticated area: dashboard, case, consultation,
│   │                      # user, settings, audit
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   └── cron/{reminders,storage-gc}/route.ts
│   └── {layout,error,global-error,not-found}.tsx
├── components/{ui,layout}/   # Shared primitives and app chrome
├── features/{domain}/        # Domain logic: actions, queries, mutations,
│                              # schemas, components, __tests__
├── generated/prisma/         # Generated client (gitignored)
├── lib/{infra,security,validation,domain,primitives,files,messaging,hooks}/
├── test-utils/               # Test fixtures and auth setup
├── styles/variables.css      # Design tokens
└── stories/                  # Storybook stories
```

## Shared library groups

`src/lib/` is grouped by role. Import the deep path; there are no barrels. Add new modules to the
matching group, not to the root (`__tests__/` stays flat).

- **infra/** - singletons, config, cross-cutting services (`prisma`, `auth`, `s3`, `env`, `logger`)
- **security/** - guards, RBAC, errors, response envelopes
- **validation/** - Zod builders and shared schemas
- **domain/** - lifecycle, row locks, pagination, paths, sorting
- **primitives/** - dependency-free helpers (`date`, `types`, `promise`, `filter-params`)
- **files/** - file type registry, storage cleanup, upload policy, previews
- **messaging/** - email sender and templates, developer allowlist
- **hooks/** - client-only UI helpers and toast utilities

`src/lib/` must not import from `src/features/`. ESLint enforces this. The exceptions are
`infra/auth.ts` (NextAuth user lookup) and `hooks/useFileUpload.ts` (shared upload hook).

## Data flow

- **API routes** are limited to NextAuth and cron webhooks. Do not add REST endpoints for
  application data.
- **Server Actions** (`actions.ts`) handle every mutation, form submission, and infrastructure call
  such as presigning URLs.

Each feature owns these files:

| File           | Purpose                                              | Runs on              |
| -------------- | ---------------------------------------------------- | -------------------- |
| `queries.ts`   | Prisma reads (`findUnique`, `findMany`, aggregates)  | Server only          |
| `mutations.ts` | Prisma writes (`create`, `update`, `delete`)         | Server only          |
| `actions.ts`   | Guards, Zod validation, authorization, orchestration | Server, called by UI |
| `schemas.ts`   | Zod schemas shared with client forms                 | Both                 |
| `components/`  | Feature-specific components                          | Client or server     |
| `__tests__/`   | Unit tests                                           | Test                 |

Components call Server Actions for anything that needs authorization or mutation safety. Server
Components may call `queries.ts` directly for reads when session parameters are handled explicitly.

Security rules, input validation, and action responses: [Security](./security.md).
Coding conventions: [AGENTS.md](../AGENTS.md). File storage:
[Document management](./document-management.md).

## App version

The sidebar reads `NEXT_PUBLIC_APP_VERSION`:

| Context                 | Value                                         |
| ----------------------- | --------------------------------------------- |
| CI release build        | CalVer tag, e.g. `v2026.07.12.0`              |
| Local dev (env var set) | `0.0.0-dev` from `.env.example`               |
| Local dev (no env var)  | `version` field in `package.json`             |
| Docker build (no arg)   | `0.0.0-dev` from the Dockerfile `ARG` default |

Override locally: `NEXT_PUBLIC_APP_VERSION=my-branch pnpm dev`.
