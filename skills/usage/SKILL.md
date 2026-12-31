---
name: usage
description: Tokens your sessions used, by day, project and model.
argument-hint: [days]
disable-model-invocation: true
---

Run `node "${CLAUDE_SKILL_DIR}/../../scripts/deskfloor.mjs" usage --days 7`, or the number of days asked for ($ARGUMENTS). Give the total, what stands out, and a short table by project. It counts output tokens in logs on this computer. Costs are Claude Code's estimates, not a bill.
