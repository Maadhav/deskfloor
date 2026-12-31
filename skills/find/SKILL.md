---
name: find
description: Find which past session did something, and reopen it.
argument-hint: [words]
disable-model-invocation: true
---

Run `node "${CLAUDE_SKILL_DIR}/../../scripts/deskfloor.mjs" find $ARGUMENTS --days 30`. Every word must match, so use one or two distinctive ones, and widen with `--days 90` if nothing comes back. Give the best match, why it matched, and its reopen command in a code block. If two fit equally, show both.
