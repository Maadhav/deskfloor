---
name: check
description: See if agents changed the same files or got stuck, before you merge.
disable-model-invocation: true
---

Run `node "${CLAUDE_SKILL_DIR}/../../scripts/deskfloor.mjs" check`. The same file in two sessions is a warning, not proof of a conflict. If there are overlaps in a git repository you can read, compare the branches for those files only, say whether the same lines changed, and suggest a merge order. Change nothing.
