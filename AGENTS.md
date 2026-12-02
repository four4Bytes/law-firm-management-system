# AGENTS.md - Law Firm Management System

Rules for AI coding agents. Read this file before writing code. It takes priority over general defaults.
Detailed specifications live in `documentation/`; the pointers below say where.

## Contents

1. [Working agreements](#1-working-agreements)
2. [Commands](#2-commands)
3. [Architecture and stack](#3-architecture-and-stack)
4. [Styling](#4-styling)
5. [Components](#5-components)
6. [Data layer and storage](#6-data-layer-and-storage)
7. [Security and boundaries](#7-security-and-boundaries)
8. [Errors and toasts](#8-errors-and-toasts)
9. [Async](#9-async)
10. [TypeScript](#10-typescript)
11. [Testing](#11-testing)
12. [General](#12-general)
13. [Documentation (TSDoc)](#13-documentation-tsdoc)

## 1. Working agreements

- Never commit, push, or open a PR unless asked.
- Read the actual file before changing it. Do not assume its contents.
- Run only the commands the touched files need:

  | Files touched                                       | Run                                                          |
  | --------------------------------------------------- | ------------------------------------------------------------ |
  | `.md`, `.css`, non-schema `.json`                   | `pnpm format`                                                |
  | `.ts` / `.tsx` / `.js` / `.jsx`                     | `pnpm format && pnpm lint && tsc --noEmit`                   |
  | `schema.prisma`                                     | `pnpm prisma format && pnpm prisma:generate && tsc --noEmit` |
  | `tsconfig.json`, `next.config.*`, `eslint.config.*` | `pnpm validate`                                              |
  | Mix of the above                                    | Union of their commands                                      |

- `tsc --noEmit` checks the whole project graph, so it cannot be scoped to one file. Every `.ts`/`.tsx`
  change gets the full `format && lint && tsc`.
- Also run `pnpm build` when the change touches `.ts`/`.tsx`, `schema.prisma`, or config.

## 2. Commands

- Full command list: `documentation/getting-started.md#available-commands`.
- Task runner: `just --list`. `justfile` replaced the old Makefile; do not add `make` targets.

## 3. Architecture and stack

- Stack: Next.js 16 (App Router), React 19, TypeScript strict, Prisma 7 + Postgres, NextAuth v5,
  Zod, CSS Modules, `react-aria-components`. Directory layout and data flow:
  `documentation/architecture.md`.
- API routes are limited to NextAuth (`src/app/api/auth/[...nextauth]/`) and cron webhooks
  (`src/app/api/cron/*/`). Do not add REST endpoints for application data.
- All state changes go through Server Actions (`actions.ts`). Components never call `mutations.ts`
  directly, and call `queries.ts` directly only when session parameters are handled explicitly.
- `src/lib/` must not import from `src/features/`. ESLint enforces this. The only exceptions are
  `infra/auth.ts` and `hooks/useFileUpload.ts`.
- `src/test-utils/` is test-only. Never import it from production code.

## 4. Styling

- Use CSS Modules imported as `styles`, composed with `clsx`. Never use inline styles (except in
  Storybook) or global element selectors.
- Nest CSS Module rules to mirror the component hierarchy.
- Accept and forward external `className` props.
- Tokens: primitives (`--raw-*`) → semantic (`--color-*`, `--space-*`). Prefer semantic tokens. A
  hardcoded value is fine once; move it to `src/styles/variables.css` on second use.
- Desktop first. Prefer flexbox over grid. Use `@media` only at literal `48rem` (CSS variables do not
  work in media queries). Do not detect viewport in JS or build separate mobile/desktop components.

## 5. Components

- Scan `src/components/` and `src/lib/` first. Reuse existing components and utilities.
- Start interactive components and components using browser APIs with `"use client"`.
- Co-locate shared components in `src/components/{category}/{ComponentName}/` (component + CSS
  module). Feature-specific components go in `src/features/{domain}/components/`.
- Stories live in `src/stories/` and import via `@/` aliases, never relative `./` paths.
- To wrap an Aria primitive, extend its props in an explicit interface, add local variants, apply
  the CSS module with `clsx`, and forward `className`.

## 6. Data layer and storage

- Each feature owns `actions.ts` (auth, Zod validation, authorization, orchestration), `queries.ts`
  (Prisma reads), and `mutations.ts` (Prisma writes). Components call actions, not queries or
  mutations, when authorization or filtering is involved.
- Never import `prisma` outside `queries.ts` and `mutations.ts`.
- File uploads never stream through Next.js. The client gets a presigned URL from a Server Action
  and uploads directly. Details: `documentation/document-management.md`.
- Cascade deletes remove `Document` rows before purging S3 objects. Never reverse the order.
  Details: `documentation/document-management.md`.
- Client modules, including Zod schemas used in the browser, must import Prisma enums and models
  from `@/generated/prisma/browser`. The `client` entry imports `node:` builtins and breaks
  `next build`.
- `can(userRole, permission, access?)` from `@/lib/security/rbac` is for presentation only.
  Never hide per-record actions (View, Edit, Delete) with it. Render them, let the Server Action
  return an envelope, and show the denial with `src/lib/hooks/toast-utils.ts`. Use client-side gating
  only for coarse UI such as tabs and Add buttons. Render links to inaccessible pages too; the
  destination shows an access-denied body.
- RBAC answers who may act; lifecycle answers when. Transition tables are in
  `src/lib/domain/lifecycle.ts`. Never add status conditions to the RBAC matrix. Terminal status
  does not lock record content. The only freezes are the listed field locks.
  Details: `documentation/lifecycle.md`.

## 7. Security and boundaries

- Every exported Server Action validates input with `z.safeParse()` before business logic. Schemas
  live in feature `schemas.ts` files so client forms can reuse them.
- Every exported schema exports a `z.infer` output alias and a `z.input` input alias (name + `Input`).
  Consumers import the aliases; never write `z.infer<typeof ...>` or `z.input<typeof ...>` outside
  the schema file.
- Strings use `.trim().min(1).max()` with the database limit. IDs use `.uuid()` or `.cuid()`.
  Enums use `z.enum(PrismaEnum)` from `@/generated/prisma/browser`. Do not cast raw input with `as`.
- Clients pass typed objects, not raw `FormData`. Coerce form values on the client. Reuse
  `src/lib/validation/form-utils.ts` and `useModalForm`.
- Modal forms use React Aria's default `validationBehavior="native"`. Wrap fields and actions in a
  RAC `<Form onSubmit={...}>`; submit button is `type="submit"`, Cancel is `type="button"`. Never use
  `validationBehavior="aria"`: it shows errors before interaction. Use the `form-utils` message
  builders; never surface raw Zod messages.
- Call `requireAuth()` or `requirePermission(...)` at the top of the action. Both throw. Check
  record-scoped cells with `assertRecordPermission(...)` or `can(...)` after loading the access
  context. Do not write ad-hoc `auth()` checks.
- Read actions throw for unrecoverable errors. Write actions catch and return `ActionStatusResponse`
  or `ActionDataResponse<T>`.
- Details: `documentation/security.md`.

## 8. Errors and toasts

- Write actions never return raw string errors. Use the factories in
  `src/lib/security/action-response.ts` (`actionForbidden`, `actionNotFound`, `actionInvalid`,
  `actionConflict`, `actionLocked`, `actionTaskLocked`, `actionUnauthorized`). Every error has a
  `code`, a short `title`, and a mandatory `description` that names the next step.
- Route caught exceptions through `toActionResponse(...)` from `src/lib/security/errors.ts`. It maps
  known errors to presets, logs unknown causes, and returns a sanitized envelope. Never use a bare
  `catch {}`. Never send stack traces or Prisma internals to the client.
- Client components enqueue toasts only through `src/lib/hooks/toast-utils.ts`. Ad-hoc `queue.add(...)`
  calls in feature code are banned. Every toast has a title and a description.
- Titles: short sentence case, no trailing period. Descriptions: complete sentences ending with a
  period.

## 9. Async

- Prefer `async/await` with `try...catch`. Use `.then()/.catch()` only when it is clearer or required.
- Never leave a rejection unhandled. Surface client failures through the toast helpers; handle server
  failures as in section 8.
- Inside `useEffect`, wrap async work in a local `async function` and invoke it. Use `void` for
  fire-and-forget calls.

## 10. TypeScript

- Do not combine inline type declarations with object destructuring in a parameter signature
  (`({ a, b }: { a: string; b: string })`). Destructure inside the function body.
- Pass complex inputs as one named object (`payload: DocumentPayload`). React components are exempt:
  an explicit props interface may be destructured in the signature.
- Small inline object types are allowed only with 3 or fewer primitive properties, no destructuring
  in the signature, and scope inside a non-exported helper.
- Name types after the data, not the function. Avoid `ProcessDataArgs`; use `DocumentPayload`.
- Declare return types on exported actions, public endpoints, and shared hooks. Let internal helpers
  infer theirs.
- Prefer ternaries for simple two-way choices. Use early returns for multi-branch logic. Do not nest
  ternaries.
- Do not create types for trivial shapes or simple projections. Use `Pick<PrismaModel, Keys>`. Give
  a semantic name only when the shape is reused across layers or adds computed fields.

## 11. Testing

- Follow `documentation/testing.md`. It is the canonical guide.

## 12. General

- Write idiomatic, modular code. Prefer readability over cleverness.
- Use named exports. Next.js special files (`page.tsx`, `layout.tsx`, `error.tsx`, `route.tsx`, etc.)
  are the exception; use inline `export default function`.
- PascalCase components and types; camelCase variables, functions, and files; PascalCase component
  directories. Prisma fields are `snake_case`; models and enums are PascalCase.
- Husky: pre-commit runs `lint-staged` (Prettier + ESLint); pre-push runs `pnpm validate && pnpm test`.

## 13. Documentation (TSDoc)

- TSDoc (`/** ... */`) is required for all functions and exported types/interfaces in `src/lib/`
  and for Server Actions.
- Use `@param`, `@returns`, and `@typeParam` where applicable. Keep lines within 100 characters.
- Do not add TSDoc to feature or component code. Add comments only when the code cannot explain
  itself.
