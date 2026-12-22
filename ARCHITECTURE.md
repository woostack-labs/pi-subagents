# Architecture

What you can't easily see from the code. Start reading at `src/pi-extended-subagents.ts`, which registers the tools, commands and session hooks.

## The parts

- **`coordinator.ts`** is the only record of what is running. It admits tasks, queues them, counts budgets, passes messages, and stops and drains work.
- **`child-execution.ts`** creates the Pi SDK session for one task and saves its output. It works on the coordinator's own record and asks the coordinator before it spends a request or runs a tool.
- **`profiles.ts`**, **`model-policy.ts`**, **`capabilities.ts`** and **`scheduling.ts`** decide what a task may do.
- **`hub.ts`**, **`subagent-widget.ts`** and the **`profile-*.ts`** screens only display that state and send requests to it.

`subagent` and `delegate_task` are two forms of the same tool. `subagent` rewrites its arguments and calls the other one.

## Rules to keep

**Tool calls go through the parent.** A subagent's `read`, `edit` or `bash` is a wrapper around the parent's `ctx.executeTool`. Calling Pi's tool implementation directly would skip the user's permission hooks. The wrapper checks again before each call that the tool is still on, still built in and still allowed.

**Permissions only shrink.** The user's `delegation.json` grants, and the project file, the task and every ancestor can only take away. Resuming or following up checks the settings again and keeps the narrower of the old and new grants.

**A batch is checked before anything starts.** `admitAuthorized` is synchronous, so nothing is registered, written to disk or launched until every task in the call has passed.

**A slot is free only after real drain.** Status can say `cancelled` while a tool or provider is still working. The slot, and the parent's result, wait until it returns.

**A waiting parent keeps its slot.** Nested calls that can't start at once are rejected. Queuing them behind the parent that is waiting for them would deadlock.

**Every action names an ID and a generation.** A follow-up keeps the ID and raises the generation, so an old button press or callback can't reach newer work.

**Children get nothing by default.** `childResources` builds an empty loader. Prompts, skills and tools are added one by one. Credentials stay in the parent, and `model-adapter.ts` forwards each request to the parent's model registry.

**Models are never guessed.** Provider, ID and effort must match a grant exactly. Only a fallback chain that the user wrote can move a task to another model.

## Choices that look odd

- Tasks end with the parent session. There is no daemon and no recovery after a restart, because grants and sign-in belong to that session. Saved transcripts are for reading.
- There are no write locks. An earlier version ran one writer at a time, which blocked useful parallel work and still couldn't stop edits from outside Pi.
- Tool schemas are flat objects, with stricter checks in `tool-schemas.ts`. Some providers drop a schema whose root is `anyOf`.
- Deadlines pause a task, but request and tool limits cancel it. Both are counted per run, so a resume gets a new allowance.
- An unsupported Pi version blocks starting work but still loads the extension, so people can see and stop tasks.
- `index.ts` exists so that Pi shows the package name without a file suffix.
- Nothing here creates worktrees, runs workflow scripts or schedules work. Other tools do that and call this one.
