# Security

## Authentication

Google OAuth 2.0 is the only provider. There is no password login. Sessions use JWT, not database
sessions.

Sign-in flow:

1. The user authenticates with Google.
2. The `signIn` callback requires `email_verified = true`.
3. An email in `DEVELOPER_EMAILS` gets a `Dev` user upserted and is granted access. This bootstrap
   path bypasses the `User` table.
4. Other emails require an active `User` row. Otherwise access is denied.
5. `syncUserFromGoogle` updates the user's name and avatar.

| Callback                      | Purpose                                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jwt({ token })`              | Looks up the user by `token.email`. Returns `null` for deleted users. Flags deactivated users with `isActive: false` so the proxy can redirect to `/deactivated`. Projects `role` and `id`. |
| `session({ session, token })` | Projects `role`, `id`, `isActive`, and `image` onto the session.                                                                                                                            |

`DEVELOPER_EMAILS` is a comma-separated allowlist. There is no registration page, so this is the
bootstrap path. Add the email, sign in to create the `Dev` user, use it to create `Admin` users,
then deactivate or remove the `Dev` user. `src/instrumentation.ts` creates `Dev` users at startup
for allowlisted emails not yet in the database. See `src/lib/messaging/developer-emails.ts` and
`src/features/users/mutations.ts:upsertDeveloperUser`.

## Authorization

Guards live in `src/lib/security/auth-guards.ts`. They throw; there is no non-throwing variant.

| Function                      | Throws           | Purpose                                                                                   |
| ----------------------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| `requireAuth()`               | `"Unauthorized"` | Requires a session with `id`, `email`, `role`, and `name`. Deactivated users are blocked. |
| `requirePermission(...)`      | `"Forbidden"`    | Calls `requireAuth()`, then checks the RBAC matrix. Context-free cells only.              |
| `assertRecordPermission(...)` | `"Forbidden"`    | Checks a permission against a record's `AccessContext` after the record is loaded.        |

For a write action, call the guard inside the `try` block. `toActionResponse(...)` maps
`UnauthorizedError` and `ForbiddenError` to the standard envelopes. Do not build denial responses by
hand.

```ts
export async function createCaseAction(
  payload: CaseCreatePayloadInput,
): Promise<ActionDataResponse<{ id: string }>> {
  try {
    const session = await requirePermission("case.create");
    const parsed = CaseCreatePayloadSchema.safeParse(payload);
    if (!parsed.success) return actionInvalid("case");

    const createdCase = await createCase({ ...parsed.data, created_by_user_id: session.id });
    return { success: true, data: { id: createdCase.id } };
  } catch (error) {
    return toActionResponse(error, "create case");
  }
}
```

RBAC is enforced from `src/lib/security/rbac.ts`, which mirrors [RBAC.md](./RBAC.md) cell by cell.
Context-free writes use `requirePermission(...)`. Record-scoped writes and reads use `requireAuth()`
plus `can(role, permission, accessContext)` after loading the context
(`getCaseAccessContext`, `getConsultationAccessContext`, `getTaskAccessContext`, etc.). The `Role`
enum in `prisma/schema.prisma` defines `Dev`, `Admin`, `BranchManager`, `Lawyer`, `Paralegal`, and
`ProcessServer`.

Lifecycle is the second axis: RBAC answers who may act, record state answers when. Rules live in
`src/lib/domain/lifecycle.ts` and are enforced in actions and mutations, never in the RBAC matrix.
Terminal status does not lock content. The only freezes are the enumerated field locks in
[Lifecycle](./lifecycle.md) §4.

## Input validation

Every Server Action validates with `z.safeParse()` before business logic. Schemas live in feature
`schemas.ts` files and are reused by client forms. Shared builders live in
`src/lib/validation/form-utils.ts`.

| Builder                        | Purpose                                                     |
| ------------------------------ | ----------------------------------------------------------- |
| `requiredText(max, label)`     | Trimmed string, `min(1)` + `max(max)`, with a user message. |
| `optionalText(max, label)`     | Optional trimmed string with a length cap.                  |
| `requiredEnum(enumObj, label)` | Must match a member of the given Prisma enum.               |
| `emailText(label)`             | Trimmed email, max 255.                                     |
| `positiveNumber(max, label)`   | Coerced positive number with a cap.                         |
| `nonNegativeInteger(label)`    | Integer >= 0.                                               |

Each exported schema has two derived aliases:

```ts
export const CaseCreatePayloadSchema = z.object({ ... });
export type CaseCreatePayload = z.infer<typeof CaseCreatePayloadSchema>;
export type CaseCreatePayloadInput = z.input<typeof CaseCreatePayloadSchema>;
```

The output alias is the parsed shape passed to mutations. Keep an established name when one exists
(`CaseCreatePayload`, `ClientData`). The input alias appends `Input` and describes the pre-parse
shape used by Server Actions and `useModalForm<TArgs>`. It matters when a schema coerces or defaults
a field, because the two shapes then differ. Write `z.infer<typeof ...>` and `z.input<typeof ...>`
only inside `schemas.ts`; consumers import the aliases.

Strings are `.trim().min(1)` with a `.max()` matching the database column. Whitespace-only values
are rejected. IDs use `.uuid()` or `.cuid()`. Enums use `z.enum(PrismaEnum)` from
`@/generated/prisma/browser`. Raw strings are never cast with `as`.

Clients pass typed objects, not raw `FormData`. Form-to-object coercion happens on the client before
the transition boundary.

## Action responses

| Action type                       | Return                                                           | Errors                                                         |
| --------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- |
| Read (queries, paginated fetches) | Data directly, e.g. `Promise<{ rows: T[]; nextCursor: string }>` | Throw. The framework error boundary handles display.           |
| Write (create, update, delete)    | `ActionStatusResponse` or `ActionDataResponse<T>`                | Catch and return a structured envelope. Never leak exceptions. |

`ActionStatusResponse` is defined in `src/lib/security/action-response.ts`:

```ts
interface ActionStatusResponse {
  success: boolean;
  error?: { code: ActionErrorCode; title: string; description: string };
}
```

Use the exported factories (`actionForbidden`, `actionNotFound`, `actionInvalid`, `actionConflict`,
`actionLocked`, `actionTaskLocked`, `actionUnauthorized`). The `description` is mandatory and names
the next step. Build custom failures with `actionError(code, title, description)`. Never hand-roll
`{ success: false, error: ... }`.

`toActionResponse(error, operation, conflict?)` in `src/lib/security/errors.ts` is the single catch
path. It maps known errors to presets, logs unknown causes with `logError`, and returns a sanitized
envelope. See [AGENTS.md](../AGENTS.md) §8 for the toast rules.

## File uploads

Files never stream through Next.js. The client asks a Server Action for a presigned URL, then
uploads directly from the browser. Full flow, key binding, validation, and cleanup:
[Document management](./document-management.md).

| Operation      | Default expiry |
| -------------- | -------------- |
| Upload (PUT)   | 5 minutes      |
| Download (GET) | 1 hour         |

Object keys follow `{parentType}/{parentId}/{uuid}.{ext}`. Control characters and quotes are
stripped from download filenames in `Content-Disposition`. Both helpers are in
`src/lib/infra/s3.ts`.

SeaweedFS SSE-S3 encrypts objects on write. The application never sets encryption headers. See
[Deployment - Storage encryption](./deployment.md#storage-encryption).

## Environment variables

All `process.env` reads go through typed accessors in `src/lib/infra/env.ts`:

| Accessor                             | Behavior                                   |
| ------------------------------------ | ------------------------------------------ |
| `getRequiredEnvVar(name)`            | Throws if unset, empty, or whitespace-only |
| `getOptionalEnvVar(name, fallback)`  | Returns the fallback when unset            |
| `getEnvBoolean(name)`                | Parses `true`/`1`/`yes`/`on` as true       |
| `getRequiredInteger(name)`           | Throws if missing or not an integer        |
| `getOptionalInteger(name, fallback)` | Returns the fallback when unset            |

Misconfiguration fails early with a clear message.

## Audit logging

All structural mutations write an `AuditLog` row through `logAudit` in
`src/features/audit/mutations.ts`.

| Field                       | Content                                      |
| --------------------------- | -------------------------------------------- |
| `actor_user_id`             | The authenticated user                       |
| `action`                    | Mutation name, e.g. `"consultation.created"` |
| `entity_type` / `entity_id` | The affected resource                        |
| `details`                   | Human-readable summary                       |

Audit rows are immutable. No API can edit or delete them, and all roles have read-only access.
Note entries retain only the event metadata and note ID. They never copy note content, previews, or
content-derived details, including on delete. There is no automatic retention cutoff. This policy
applies to new entries; older previews need a separate data cleanup.

## Cron jobs

Docker and self-hosted deployments run `node-cron` jobs inside the Next.js process via
`src/instrumentation.ts`: reminders daily at app-timezone midnight and storage GC weekly. No external
authentication is needed for either.

On Vercel, `GET /api/cron/reminders` and `GET /api/cron/storage-gc` require
`Authorization: Bearer <CRON_SECRET>`. Generate the secret with `openssl rand -hex 32`.

## Client bundle

Import Prisma types used by client components from `@/generated/prisma/browser`. The `client` entry
imports `node:` builtins, which break Turbopack and `next build`.

## Email

Transactional email uses Nodemailer. `EMAIL_FROM` sets the sender address; quote it if it contains
spaces or `<>`. `dispatchNotifications` in `src/features/notifications/dispatch.ts` sends only to
intended recipients.
