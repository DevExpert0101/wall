# THE WALL: project wiki

This folder is the project's **permanent memory**. People and AI agents read it before starting work, and update it after, so no work is repeated and nothing is forgotten.

## Pages

| Page | What it answers |
|---|---|
| [status.md](status.md) | Where are we right now? What's next? Test baseline |
| [issues.md](issues.md) | Known bugs and backlog, with stable IDs (ISSUE-NNN, ENV-NNN) |
| [log.md](log.md) | What was done, when, why. Standing decisions |
| [overview.md](overview.md) | What the product is, the two modes, the lifecycle, the vocabulary |
| [wall-design.md](wall-design.md) | Implementation brief for photoreal stone, carved lettering and responsive design |
| [architecture/database.md](architecture/database.md) | Tables, RPCs, RLS, migrations |
| [architecture/server.md](architecture/server.md) | API routes, publish flow, simulation mode, lifecycle, env |
| [architecture/frontend.md](architecture/frontend.md) | Pages, components, admin console, design system, tests |

## Workflow (required)

**Before starting a task:**

1. Read `status.md`.
2. Search `issues.md` and `log.md` for the area you're touching. It may already be known, fixed or decided.
3. Read the relevant architecture page instead of re-exploring the code from scratch.

**After finishing a task:**

1. `issues.md`: mark fixed items `FIXED (commit, date)`. Add any new issue with the next ID.
2. `log.md`: add a dated entry at the top (what changed, why, commit). Add any decision made.
3. `status.md`: update the health checks, in-progress work and next-up list.
4. If the structure changed (a new migration, route, table or concept), update the matching architecture page and its "Last mapped" line.

**Conventions:**

- Use repo-relative paths with line numbers (`src/lib/data/event.ts:104`). Line numbers drift, so treat them as hints.
- Write facts, not plans. Plans go in `status.md` under "Next up".
- Keep pages short. Link to code rather than pasting it.
