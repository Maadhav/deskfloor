---
name: brief
description: What your agents are doing and what needs you, as text.
disable-model-invocation: true
---

Run `node "${CLAUDE_SKILL_DIR}/../../scripts/deskfloor.mjs" brief`. Report in at most eight lines: what is waiting for the user and the exact question, what stopped and why, what is being worked on, what finished. Name the session to open for anything waiting.
