# Documentation

| Document                                            | Covers                                                      |
| --------------------------------------------------- | ----------------------------------------------------------- |
| [Getting Started](./getting-started.md)             | Setup and dev server                                        |
| [Developer Environment](./developer-environment.md) | Nix + direnv on Windows, Linux, macOS                       |
| [Architecture](./architecture.md)                   | Stack, layout, data flow                                    |
| [Models](./models.md)                               | Entities, fields, enums (mirror of `schema.prisma`)         |
| [Security](./security.md)                           | Auth, validation, action security, uploads, audit           |
| [Deployment](./deployment.md)                       | Releases, Docker, Vercel, storage encryption, cron setup    |
| [RBAC](./RBAC.md)                                   | Permission matrix (canonical)                               |
| [Notifications](./notifications.md)                 | Notification and reminder pipelines (canonical)             |
| [Lifecycle](./lifecycle.md)                         | Transitions and field locks (canonical)                     |
| [Dates & timezones](./dates-and-timezones.md)       | App-timezone rule, helpers, drift failure modes (canonical) |
| [Case workflow](./case-workflow.md)                 | Case status matrix, closing, reopen                         |
| [Consultation workflow](./consultation-workflow.md) | Status matrix, accept-to-case handoff, rescheduling         |
| [Task review workflow](./task-review-workflow.md)   | Task derivation, review chain, reopen                       |
| [Milestone workflow](./milestone-workflow.md)       | Status matrix, due-date rules, reschedule, reopen           |
| [Open questions](./open-questions.md)               | Product decisions not yet confirmed with the client         |
| [Testing](./testing.md)                             | Test rules, fixtures, helpers                               |
| [Seeding](./seeding.md)                             | Seed scenarios and the rows that demonstrate them           |
| [Secrets](./secrets.md)                             | sops + age secrets, onboarding, deploy flow                 |

Start with [Getting Started](./getting-started.md).
