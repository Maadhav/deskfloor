---
name: settings
description: Change the office's design, names, departments, alerts or privacy.
argument-hint: [what to change]
disable-model-invocation: true
---

Request: $ARGUMENTS

`node "${CLAUDE_SKILL_DIR}/../../scripts/deskfloor.mjs" config` lists every setting; `config <key> <value>` changes one at once. `projects`, `names` and `hide` are JSON and are replaced whole, so read the current value first and keep what is there, for example `config projects '{"shop-web":{"name":"Web shop","department":"Storefront","color":"#2f6fe0"}}'`.

Agents get a random first name and keep it. `names` replaces it for one session, by session id: `{"<session id>":"Mika"}`. `find <words>` prints the id in its reopen command.

To give a repository the same name, department and colour for everyone, add `.claude/deskfloor.json` to it, like `examples/team-file.json` two folders up.
