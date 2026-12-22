# Workspaces and lifetime

Subagents work in your checkout, inside your running Pi session.

## Shared files

Several subagents can write at the same time as you and Pi. Nothing locks files, merges edits or undoes them. Give each writer its own files, and keep Git operations and generated files to one task at a time. A review that runs while others are writing may see half-finished work, so run it again when they are done.

Stopping a task doesn't undo what it already wrote. Check the files before you retry or resume.

## Run in another directory

Pass `cwd` to run a task in an existing directory, such as a Git worktree you made:

- File paths and shell commands are resolved in that directory. Your session's permission checks still run, and they see the full paths and a `cd` in front of shell commands.
- Settings and trust still come from the directory Pi was started in. The other directory's `.pi/delegation.json` is not read.
- **This is not a sandbox.** A subagent can reach anything your session's permissions allow, including files outside the directory.
- Paths that start with `~` or `@` are refused.

This extension doesn't create, commit, merge or remove worktrees. You or another tool do that, so you choose the branch and decide what gets merged.

## How long tasks live

Tasks run inside your Pi session. Closing Subagent Hub doesn't stop them, but quitting Pi or running `/reload` stops them all, and they can't be resumed afterwards. Their [saved output](usage.md#saved-output) stays on disk.

## Use with a scheduler

This extension has no scheduler, so you can pair it with any extension that does. For example, [`@howarewoo/pi-schedule`](https://github.com/woostack-labs/pi-schedule) can check on long background tasks:

1. Start the tasks in the background and keep their IDs.
2. Create a recurring prompt with pi-schedule's `schedule` tool:

   ```json
   {
     "action": "create",
     "cron": "*/10 * * * *",
     "name": "subagent-checkin",
     "prompt": "Check each running subagent with action status and steer any that have stalled."
   }
   ```

3. Cancel it when the tasks are done, with `{"action":"cancel","id":"<job id>"}`. Every run starts a turn and uses tokens.

Finished tasks wake Pi on their own, so the check-in is only for tasks that stall. pi-schedule restores its jobs when you reopen a session, but the subagents are gone by then, so cancel old check-ins. Schedule from your main session, because subagents don't load other extensions.
