# Testing Guide

Rules for the Vitest suite. [AGENTS.md](../AGENTS.md) §11 points here.

## Layout

- Tests live in `__tests__/` next to the code: `src/features/users/__tests__/queries.test.ts`.
- Use `*.test.ts` for logic and `*.test.tsx` for components.
- Shared helpers live in `src/test-utils/`: `fixtures.ts` for rows, `test-setup.ts` for auth. No test
  glob matches this directory, and it is exempt from the `src/lib/` TSDoc rule.

## Structure

One `describe` per exported unit, one `it` per behavior:

```ts
describe("deactivateUserAction", () => {
  it("returns an error when deactivating the last active Admin/Dev", ...);
  it("deactivates a regular user successfully", ...);
});
```

When only inputs vary, use `it.each` instead of copying the body:

```ts
it.each([
  { role: "Paralegal", field: "case.create" },
  { role: "ProcessServer", field: "case.create" },
])("denies $field for $role", async ({ role, field }) => { ... });
```

## Fixtures

Build rows from `src/test-utils/fixtures.ts`. Never define local row factories.

```ts
import { mockUser } from "@/test-utils/fixtures";

vi.mocked(prisma.user.findMany).mockResolvedValue([
  mockUser({ id: "u1", name: "Alice", last_seen_at: recentDate }),
]);
```

Rebase relational shapes on the shared row with a spread:

```ts
const mockCase = (overrides: Record<string, unknown> = {}) => ({
  ...mockBaseCase(),
  client: { name: "Alice Client" },
  caseAssignments: [{ user: { name: "Bob Lawyer" } }],
  ...overrides,
});
```

Override defaults only when the test depends on the value. When shared defaults change, update the
expectations, not the fixture.

## Sessions

Set auth state with `setupAuth(...)` or `setupAuthError(...)`. Never inline session literals.

```ts
import { mockSessionUser } from "@/test-utils/fixtures";
import { setupAuth, setupAuthError } from "@/test-utils/test-setup";

it("returns an error when unauthorized", async () => {
  setupAuthError(new UnauthorizedError());
  ...
});

it("updates the session user's last seen timestamp", async () => {
  const session = setupAuth();
  ...
  expect(updateUserLastSeen).toHaveBeenCalledWith(session.id);
});
```

Keep `vi.mock("...", ...)` in each file. Vitest hoists `vi.mock` above imports, so the declaration
cannot be centralized. Only rows and setup calls are shared. `setupAuth` tolerates files that mock
`requireAuth` alone; it drives `requirePermission` only when the mock provides it.

## Mocking Prisma

```ts
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: vi.fn(), findMany: vi.fn() } },
}));
```

Declare only the methods the file uses. Reset with `vi.clearAllMocks()` in `beforeEach`. Keep
file-specific stub defaults next to the behavior they support.

## Assertions

- Prefer exact `toEqual` shapes for mapped rows. They pin the query contract.
- `toMatchObject` is fine for passthrough reads such as `getNoteById`, where the query selects a
  subset.
- Never assert mock call order unless ordering is the contract. Assert return values and side effects.
- Do not use `as any`, `as never`, or `Record<string, unknown>` wrappers around rows. If a mock does
  not typecheck, suspect the query boundary first. A leaking non-plain type such as `Decimal` instead
  of `number` is a production bug. Fix the query.

## Timers

Scope fake timers to the test that needs them:

```ts
it("boundary is offline", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  try {
    ...
  } finally {
    vi.useRealTimers();
  }
});
```

Do not use file-global timer state. Cleaning up someone else's fakes in `afterEach` is a smell.

## What not to test

Do not test re-exports, framework behavior, or one-line pass-throughs. Every `it` must assert a
distinct behavior. A test that can only fail when Vitest breaks is coverage theater.
