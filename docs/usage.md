# Using delegation

You ask in plain words and Pi calls the tools. This page describes what the tools accept, so you can ask for something specific or read a call Pi made. If your Pi setup uses an explicit tool allowlist, add all three.

| Tool                  | Use                                                               |
| --------------------- | ----------------------------------------------------------------- |
| `delegate_task`       | Run one task or a batch. Waits for the result unless told not to. |
| `subagent`            | The same tasks with a shorter form. Runs in the background.       |
| `delegate_coordinate` | Message, wait for, stop, resume or follow up on an existing task. |

## Start a task or a batch

```json
{
  "tasks": [
    { "assignment": "Locate startup code", "profile": "scout" },
    { "assignment": "Review lifecycle tests", "profile": "review", "limits": { "requests": 20 } }
  ],
  "background": false
}
```

For a single task, put `assignment` and `profile` at the top level instead of in `tasks`. Every task in a batch is checked before any of them starts, so one bad entry rejects the whole call. After that, one failure doesn't stop the others. Results come back in the order you listed them.

Each task also accepts:

| Field          | What it does                                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `taskFile`     | Reads the assignment from a file. See [task files](#task-files).                                                            |
| `cwd`          | Runs in another existing directory. See [workspaces](workspaces.md#run-in-another-directory).                               |
| `resultSchema` | Requires a JSON result. See [structured results](#structured-results).                                                      |
| `limits`       | Lowers `deadlineMs`, `requests`, `tools`, `depth` or `spawns`. See [limits](configuration.md#limits).                       |
| `model`        | Picks a model you have [granted](configuration.md#models).                                                                  |
| `fallback`     | `false` turns the profile's [fallback chain](configuration.md#fallback-chains) off. `true` turns it on when `model` is set. |
| `models`       | Shortens the list of granted models for this task.                                                                          |
| `spawn`        | Shortens the list of profiles this subagent may start. `[]` means none.                                                     |
| `coordination` | Shortens the list of messaging actions this subagent may use. `[]` means none.                                              |

A task can only narrow what the profile allows. It can't add tools, models or permissions.

### Profiles

| Profile          | Tools it can have                               |
| ---------------- | ----------------------------------------------- |
| `scout`          | `read`, `grep`, `find`, `ls`                    |
| `review`         | `read`, `grep`, `find`, `ls`                    |
| `general`        | The four above, plus `write`, `edit` and `bash` |
| `implementation` | The four above, plus `write`, `edit` and `bash` |

A subagent gets the tools on this list that are also turned on in your session. With Pi's default tools, a scout gets only `read`. If none are left, or another extension has replaced one of them, the call is rejected. If codemode is on in your session, subagents have it too, limited to their own tools.

A subagent sees its assignment, its profile's instructions and the skills it was given. It does not see your conversation, your project instruction files or your other extensions, so the assignment has to include everything it needs. `general` also gets the skills available in your session.

You can change these profiles and add your own in [`delegation.json`](configuration.md) or on the [Subagent Profiles](profiles.md) screen.

### Subagents that start subagents

All four profiles can start `scout` and `review` subagents, two levels deep. These nested calls always wait for their result. If there aren't enough free slots to start the whole nested call right away, it is rejected instead of queued. When a subagent finishes or stops, any subagents it still has running are stopped too.

## Background tasks

With `"background": true`, the call returns immediately. When every task in the call has finished, Pi gets one message with all the results. That message starts a new turn, or waits its turn if Pi is busy, so it uses tokens. You get it for paused, failed and cancelled tasks as well. Nothing is resumed or retried for you.

`resume`, `followup` and `revive` also return immediately and report once in the same way.

## The `subagent` tool

```json
{
  "agent": "worker",
  "task": "Implement the approved change; follow the supplied repository guidelines and task references",
  "cwd": "/absolute/path/to/task-worktree"
}
```

- `agent` is a profile name. `worker` means `implementation`.
- It runs in the background unless you set `"async": false`.
- For a batch, use `"tasks": [{ "agent", "task", "cwd" }]`. A `cwd` next to `tasks` applies to every task that has none.
- `model` can be a string such as `provider/id:effort`. Without an effort, it uses your current one.
- A launch returns an `id` like `UUID@generation`. Pass it back exactly with `"action": "status"`, `"stop"`, `"steer"` or `"resume"`. The last two also need `message`.
- `"action": "agents"` lists the profiles you can use and `"list"` lists the current tasks.

Load only one extension that provides a tool named `subagent`. Pi uses whichever registered first.

## Work with an existing task

`delegate_coordinate` takes one action per call. A `target` is the task's `id` and `generation`.

```json
{"action":"message","target":{"id":"<task-id>","generation":1},"text":"Check the shutdown path too","mode":"steer"}
{"action":"wait","target":{"id":"<task-id>","generation":1},"timeoutMs":30000}
{"action":"followup","target":{"id":"<task-id>","generation":1},"assignment":"Now review the cancellation path"}
```

| Action           | What it does                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `message`        | Sends up to 4096 bytes to a running task. `mode` is `inbox` (default), `steer` or `followUp`.            |
| `inbox`          | Reads and clears the caller's own messages.                                                              |
| `wait`           | Waits 1 to 60000 ms for a task to finish, a message to be delivered (`messageId`), or any inbox message. |
| `status`         | Returns one task's details and its earlier generations.                                                  |
| `stop`           | Stops a task and everything it started. A stopped task can't be resumed.                                 |
| `resume`         | Continues a paused or successfully finished task in the same conversation.                               |
| `followup`       | Gives a finished task a new assignment in a new conversation.                                            |
| `park`           | Sets a finished task aside. Use `revive` instead of `followup` to give it new work.                      |
| `revive`         | The same as `followup`, for a parked task.                                                               |
| `reset_fallback` | Goes back to the first available model in a [fallback chain](configuration.md#fallback-chains).          |

**Resume or follow up?** `resume` keeps the whole conversation, the task ID and the generation. `followup` and `revive` keep the ID but start generation 2, 3 and so on with an empty conversation, so repeat anything the task needs to know. They also keep the earlier `resultSchema` unless you pass a new one. If a conversation can't be restored, `resume` fails. It never falls back to a fresh start. Failed and cancelled tasks can't be resumed, except a failed task whose fallback chain you have reset.

A message marked `accepted` or `queued` hasn't been seen yet. `delivered` means it is in the subagent's conversation, not that the model acted on it.

For one Pi session, the limits are 64 unread messages per task, 512 messages in total, 64 waits at a time, and 64 generations per task. A generation can be resumed until it has run 64 times.

### Messages between subagents

Subagents can't send messages until you [grant it](configuration.md#profile-settings). A subagent can then reach only its parent, its own subagents, and others started by the same parent. It needs their ID and generation, which you put in the assignment. It can't list other tasks or read their conversations. Waiting for a message keeps its slot, and waits that would deadlock are rejected.

## Task files

Use `taskFile` instead of `assignment` to read instructions from a text file:

```json
{ "taskFile": "tasks/review.txt", "profile": "review" }
```

The path is relative to the task's working directory and can't leave it. Hidden paths and `node_modules` are refused. The file must be UTF-8 text, from 1 to 50000 bytes and no more than Pi's `read` tool returns in one call (2000 lines). It is read once, through your session's `read` permissions, so later edits don't change a queued task.

## Structured results

Add `resultSchema` to get a JSON value that has been checked against a schema:

```json
{
  "assignment": "Review the shutdown path",
  "profile": "review",
  "resultSchema": {
    "type": "object",
    "properties": { "summary": { "type": "string" } },
    "required": ["summary"],
    "additionalProperties": false
  }
}
```

The subagent has to call `submit_result` with a matching value. It can correct a rejected value, but the first valid one is final. If it never submits one, the task fails, and a JSON answer written as text doesn't count. A submitted value also doesn't turn a cancelled or failed task into a success.

Schemas can use `type` (one name), `properties`, `required`, `items`, `additionalProperties`, `const`, `enum`, `title`, `description`, `multipleOf`, and the minimum and maximum keywords for numbers, strings, arrays and objects. References, patterns, formats and combinations such as `anyOf` are rejected. A schema can have up to 16384 characters, 256 nodes and 16 levels.

## Saved output

Results shown to Pi are shortened. The full output is saved under the parent session's directory:

```text
delegation/<parent-session-id>/<task-id>/
  transcripts/<id>.jsonl   # the whole conversation, with tool results
  result.txt               # the final answer
  structured.json          # the submitted JSON value, if there was one
```

Later generations use `<task-id>-g2/` and so on. A resumed task puts its new results in `window-2/` and so on, and earlier files are never overwritten. These files can hold anything the subagent read or wrote, so protect them like your own Pi transcripts. The [security policy](https://github.com/woostack-labs/pi-subagents/blob/main/SECURITY.md) covers file permissions.

Other extensions can follow every task through the `delegation:registry` event on Pi's event bus.
