# Deskfloor

**The office for your zero human company (ZHC).**

[![Watch the ad: robots at their desks in a bright office, with the words Give your zero human company an office](docs/ad.jpg)](https://github.com/Maadhav/deskfloor/releases/download/v1.0.0/deskfloor-ad.mp4)

[Watch the 35-second ad](https://github.com/Maadhav/deskfloor/releases/download/v1.0.0/deskfloor-ad.mp4) (downloads a 50 MB video)

See your Claude Code agents at work, and who needs you. Deskfloor turns the Claude Code sessions on your computer into a live 3D office. Each session is an agent at a desk, each subagent a helper beside it, and a team lead keeps the board, answers messages and hands out work. Desks appear as agents arrive and go when they leave. With more than twenty agents the office becomes a building, with a floor for each department.

- **It stays on your computer.** Nothing is sent anywhere, and there are no other packages to install.
- **The page uses no tokens,** however long it stays open.
- **It is free and open source.**

![A brick office building at night, one floor for each department, with an agent at every desk](docs/tower.jpg)

## Zero human company?

In a zero human company, AI agents do the work and nobody is on the payroll. Someone still makes the decisions, and that is you. Agents stop to ask questions, run into limits, and sometimes change the same file twice. With all of them in one office, you see it at a glance.

Deskfloor is the office, not the company. It shows the agents you run in Claude Code and passes on your messages. It does not start a business or run one for you.

## Install

In a terminal:

```bash
claude plugin marketplace add Maadhav/deskfloor
```

```bash
claude plugin install deskfloor@codedecoders
```

Then start Claude Code and type:

```
/deskfloor:open
```

You need Node 18 or newer, and a browser with WebGL 2, which current versions of the main browsers have.

To look around with a made-up team first, add `?demo=1` to the address, or `?demo=100` for a full building.

## What is in it

![The office by day: agents at their desks, with a list of who needs you on the right](docs/office.jpg)

| Part | What it does |
|---|---|
| Office | Who needs you, who is working, who stopped, live |
| Chat | A company channel, a channel per project, direct messages, and threads between agents and their helpers |
| Tasks | Your to-dos next to what each agent is doing; assign one and the lead hands it over |
| Team | Org chart by department |
| Reports | Standup to copy, timeline, usage, files changed by more than one agent |
| Settings | Four designs, day to night light, names, colours, alerts, privacy mode, wall display |

Click an agent to see what it is doing, its plan, and every file it wrote, sent or published, including what is in its scratchpad. An easel by the desk shows its latest picture. Scratchpads can be cleared by a restart, so files that have gone are crossed out.

![One agent up close, with its plan and the files it made](docs/agent.jpg)

Every agent gets a random first name and keeps it, woven into the carpet at its desk. Type your own in Settings to change one.

Four designs: Loft, Mission Control, Garden and Orbit.

![The four designs](docs/designs.jpg)

Keys: `1` to `5` switch views, `/` or `⌘K` searches, `0` shows the whole office or building, `Page Up` and `Page Down` change floor, `Esc` goes back. Drag to turn, scroll to zoom, click an agent to open it, or a floor to fly in.

## Commands

| Type | What you get |
|---|---|
| `/deskfloor:open` | Opens the office and puts the lead on duty |
| `/deskfloor:brief` | What needs you, in a few lines |
| `/deskfloor:standup` | Today's standup, ready to paste |
| `/deskfloor:find <words>` | Which session did something, and how to reopen it |
| `/deskfloor:check` | Files changed by more than one agent |
| `/deskfloor:usage` | Tokens by day, project and model |
| `/deskfloor:message` | Send something to another session |
| `/deskfloor:settings` | Change names, looks, alerts |

## What it costs to run

- **Tokens:** the page itself uses none. Claude Code estimates that the plugin's command descriptions add about 200 tokens to a session. The rest loads only when you use a command. A lead on duty uses nothing while waiting; each delivery is one or two short steps in the session on duty, so a new, short session is the cheapest place for it.
- **Computer:** the picture is drawn at full speed only while something moves, slowly while agents type, and not at all when the office is quiet or its window is hidden. On an older computer, choose the light picture in Settings.

## How messages work

The page cannot talk to agents by itself. The Claude session that opened the office collects what you type and delivers it with Claude Code's own messaging, under its normal permissions. With nobody on duty, messages wait. Permission prompts and pop-up questions can only be answered in the agent's own window.

## Privacy and safety

- It reads Claude Code's logs in `~/.claude/projects`, its list of running sessions, and the files agents made. It never changes them.
- Its own files (settings, names, messages, to-dos) are in `~/.claude/deskfloor`.
- The page answers only on this computer, and only to a browser that opened it with a pass.
- Files that sound like secrets are left out of the lists. That goes by name only, so a secret in an ordinary file still shows.
- Pages an agent made open cut off from the office and the internet.
- Privacy mode hides names and work when you share your screen.

## Good to know

- It shows sessions on this computer only, not ones running in the cloud or on a teammate's computer.
- It reads a log format that belongs to Claude Code and can change between versions. Anything it cannot read is left out. If the office looks emptier than it should after an update, please open an issue with your Claude Code version.

## For a team

Each person sees their own agents. To give a repository the same name, department and colour for everyone, copy `examples/team-file.json` into it as `.claude/deskfloor.json`. To share your own version of the plugin inside a company, put this folder in a private repository as `plugins/deskfloor`, with `examples/marketplace.json` as `.claude-plugin/marketplace.json`.

## Working on it

There is nothing to build. Run it from a copy of this repository:

```bash
node scripts/deskfloor.mjs start
```

Run the tests, which use pretend logs and never touch yours:

```bash
npm test
```

## Licence

MIT, Codedecoders. Deskfloor is an independent project and is not made or endorsed by Anthropic. Claude is a trademark of Anthropic.
