# @howarewoo/pi-subagents

[![npm version](https://img.shields.io/npm/v/@howarewoo/pi-subagents)](https://www.npmjs.com/package/@howarewoo/pi-subagents)
[![npm downloads](https://img.shields.io/npm/dm/@howarewoo/pi-subagents)](https://www.npmjs.com/package/@howarewoo/pi-subagents)

An extension for [Pi](https://pi.dev) that hands code exploration, reviews and implementation tasks to subagents you can watch, steer and stop while they run.

![Subagent Hub with 48 tasks: the task list on the left and the selected conversation on the right.](docs/images/subagent-hub.svg)

_Subagent Hub, drawn from the real screen with sample data._

## Why use it

- **One screen for everything.** [Subagent Hub](docs/hub.md) shows each subagent's conversation and tool calls, and lets you steer, message or stop it.
- **Your permissions still apply.** Every file and shell call goes through your session's permission checks. You decide which tools, models and skills each kind of subagent can have, and a project can only narrow that.
- **Your model, unless you say otherwise.** Subagents use the model you selected. You can allow others, or set up a [fallback chain](docs/configuration.md#fallback-chains).
- **Results you can rely on.** Ask for JSON that matches a schema, and a task that doesn't deliver it fails.
- **Work in the background.** Pi carries on and is told when the tasks finish.

Subagents run inside your Pi session and stop when it does. They share your checkout, so give each writer its own files. There is no sandbox, worktree management or scheduler. The [comparison](docs/comparison.md) lists extensions that have those.

## Install

You need Node 22.19 or newer and stable Pi 1.5.2 or newer.

```sh
pi install npm:@howarewoo/pi-subagents
```

Restart Pi and run `/subagent-profiles`. If it lists `general`, `scout`, `review` and `implementation`, the extension is loaded. See [installation and updates](docs/installation.md) for Git installs, updates and going back a version.

## Quick start

Open Pi in a project that has a `README.md`, choose a model with `/login` and `/model`, and ask:

> Use delegate_task with profile scout to read README.md and summarize this project's purpose in three bullets. Run it in the foreground.

Pi starts a scout, waits for it, and replies with its summary. Subagents use your model provider, so this can cost money.

Run `/subagent-hub` to see what the scout did. The extension adds three commands:

```text
/subagent-hub                     # watch, steer and stop subagents
/subagent-profiles                # see or change what each profile can do
/subagent-stop <id> <generation>  # stop one task and everything it started
```

## Documentation

- [Using delegation](docs/usage.md): batches, background tasks, messages, JSON results and saved output
- [Subagent Hub](docs/hub.md): the screen, its keys and the pinned widget
- [Subagent Profiles](docs/profiles.md): the screen for viewing and editing profiles
- [Configuration](docs/configuration.md): permissions, your own profiles, models, limits and other extensions' tools
- [Workspaces and lifetime](docs/workspaces.md): shared files, worktrees, and pairing with a scheduler
- [Installation and updates](docs/installation.md)
- [Comparison](docs/comparison.md) with three other subagent extensions
- [Changelog](CHANGELOG.md)

To report a vulnerability, see the [security policy](https://github.com/woostack-labs/pi-subagents/blob/main/SECURITY.md). To work on the extension, start with [AGENTS.md](https://github.com/woostack-labs/pi-subagents/blob/main/AGENTS.md).

## License

[MIT](LICENSE). One part is adapted from Pi's SDK examples; see [third-party notices](THIRD_PARTY_NOTICES.md).
