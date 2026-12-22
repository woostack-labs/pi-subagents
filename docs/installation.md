# Installation and updates

## Requirements

- Node 22.19 or newer.
- Stable Pi 1.5.2 or newer, tested with Pi 1.10.0. Other versions above the minimum are allowed but not tested.

On an older or prerelease Pi, starting, resuming and steering tasks fails with an error that names your version. You can still see and stop tasks. Update Pi and restart it.

## Install

```sh
pi install npm:@howarewoo/pi-subagents
```

Or install from Git, which follows the main branch and includes unreleased changes:

```sh
pi install git:github.com/woostack-labs/pi-subagents
```

Use one source only. If you switch, remove the old one first with `pi remove`, or Pi loads the extension twice. If you still have the old `pi-extended-subagents` package, follow the [0.1.1 instructions](../CHANGELOG.md#011) first.

Restart Pi and run `/subagent-profiles` to check that it loaded.

## Update

Let running tasks finish first. Restarting Pi or running `/reload` stops them.

```sh
pi update npm:@howarewoo/pi-subagents
```

For a Git install, use `pi update git:github.com/woostack-labs/pi-subagents`. `pi update --extensions` updates all your extensions. Plain `pi update` updates only Pi.

Then restart Pi. Before 1.0, a minor release such as 0.5.0 can change behavior, so read the [changelog](../CHANGELOG.md) first. It lists what changed and what to do.

## Pin a version or go back

```sh
pi install npm:@howarewoo/pi-subagents@0.5.3
```

For Git, add a tag: `pi install git:github.com/woostack-labs/pi-subagents@v0.5.3`. A pinned version stays put until you install another one. Going back doesn't undo changes to your settings. Before you go back to a version older than 0.5.0, remove these from your `delegation.json` files, or new tasks fail:

- `customProfiles`, `projectRoleCeilings` and `projectSpawnTargets`, and your own profiles' names in any `spawn` list
- `fallback` in any profile
- a `scheduling.deadlineMs` of `0` or above `3600000`
