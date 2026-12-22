# Comparison with other subagent extensions

Compared with their documentation in November 2026. This compares features, not speed or reliability, and the other projects may have changed since.

| Feature                      | This extension               | [nicobailon][n]            | [tintinweb][t]               | [pi-better-subagents][b]   |
| ---------------------------- | ---------------------------- | -------------------------- | ---------------------------- | -------------------------- |
| Background tasks             | Until Pi exits or reloads    | Yes, in a separate process | Until Pi exits               | Yes, in separate processes |
| Continue after restarting Pi | No                           | Durable missions           | Saved conversations          | Saved conversations        |
| Nested subagents             | Yes, they wait for results   | Yes                        | Yes                          | Opt-in, not in the sandbox |
| Messages                     | Parent, child and siblings   | Child and supervisor       | Parent to child              | Parent to child            |
| Watch and steer in Pi        | List beside the conversation | List and output pane       | List, then a separate viewer | List, output and stop      |
| Results checked by a schema  | Any task                     | Yes                        | Workflow tasks only          | Not documented             |
| Git worktrees                | [You manage them][w]         | Managed                    | Managed                      | Optional clone             |
| Workflow scripts             | No                           | Yes                        | Yes                          | Not checked                |
| Scheduled runs               | [With another extension][s]  | Yes                        | Within the session           | Not checked                |
| Sandbox                      | No                           | Not checked                | Worktrees only               | Opt-in, macOS and Linux    |

**Choose this one** to supervise work in a checkout you already have open. Subagents go through your session's permission checks, use your model unless you allow another, and can be watched and steered from one screen.

**Choose nicobailon/pi-subagents** for ready-made review loops, managed worktrees, scheduled runs, or work that continues after Pi exits.

**Choose tintinweb/pi-subagents** for Claude Code-style tools and workflow scripts, saved memory, or managed worktrees that keep changes on a branch.

**Choose pi-better-subagents** for a sandbox, or for conversations that another session can continue.

[n]: https://github.com/nicobailon/pi-subagents
[t]: https://github.com/tintinweb/pi-subagents
[b]: https://pi.dev/packages/pi-better-subagents
[w]: workspaces.md#run-in-another-directory
[s]: workspaces.md#use-with-a-scheduler
