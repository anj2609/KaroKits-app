# Session Subagent Cost

**Session:** `480a2907-1b4e-4e2d-9d7b-b57ec47175b7`  
**Updated:** 20261112_122352

Subagent spawns this session: **7**

| Agent | Spawns |
|-------|--------|
| ui-programmer | 3 |
| gameplay-programmer | 2 |
| technical-artist | 1 |
| qa-tester | 1 |

Each spawn is a fresh context window that re-reads its own inputs.
To reduce this: lower `modes.review_mode` (`/project-settings modes.review_mode=solo`)
or `modes.rigor` (`/project-settings modes.rigor=minimal`).
