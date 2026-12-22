# Configuration

You don't need any configuration to use the bundled profiles. To change them, add your own, or set limits, edit `delegation.json`, or use the [Subagent Profiles](profiles.md) screen, which edits the same files.

| File                               | What it can do                                                              |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `~/.pi/agent/delegation.json`      | Your own settings, for every project. Only this file can grant permissions. |
| `.pi/delegation.json` in a project | Narrows your settings. Ignored until you trust the project in Pi.           |

A project file can remove tools, skills, models and other permissions, and change a profile's description or instructions. It can't add permissions. Changes apply to the next task you start, not to tasks already running. A mistake in either file, such as an unknown field, stops new tasks with an error.

## Profile settings

This narrows `review` and gives it a skill and new instructions:

```json
{
  "review": {
    "tools": ["read", "grep"],
    "skills": ["/absolute/path/to/review/SKILL.md"],
    "prompt": "Review this assignment and report concrete findings with source locations."
  }
}
```

A setting you leave out keeps its current value. An empty list removes everything in it.

| Setting                 | Meaning                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `description`, `prompt` | What the profile is for, and its instructions.                                                                             |
| `tools`                 | The most it can have, from `read`, `grep`, `find`, `ls`, `write`, `edit` and `bash`. Bundled profiles can only lose tools. |
| `skills`                | Absolute paths to skill files. `general` also gets your session's skills unless you set this.                              |
| `leafTools`             | Tools from other extensions, for `general` only. See [other extensions' tools](#tools-from-other-extensions).              |
| `spawn`                 | Profiles it may start. Bundled profiles start with `["scout", "review"]`.                                                  |
| `coordination`          | Messaging actions it may use, from `message`, `inbox` and `wait`. Off by default.                                          |
| `models`                | Models it may use. See [models](#models).                                                                                  |
| `model`                 | Its default model.                                                                                                         |
| `fallback`              | Models to try in order. See [fallback chains](#fallback-chains).                                                           |
| `prewalk`               | A model to switch to after the first edit. See [prewalk](#prewalk).                                                        |

A subagent can never pass on more than it has. If a profile it starts allows a tool, skill or model that it doesn't have itself, the call is rejected.

## Add your own profiles

Put new profiles under `customProfiles` in your own file. Names use lowercase letters, digits and hyphens, and each profile must set `description`, `prompt`, `tools`, `skills`, `spawn` and `coordination`, even if they are empty.

```json
{
  "customProfiles": {
    "docs-audit": {
      "description": "Audit documentation against source",
      "prompt": "Inspect the supplied documentation and report concrete discrepancies.",
      "tools": ["read"],
      "skills": [],
      "spawn": [],
      "coordination": []
    }
  },
  "projectRoleCeilings": ["scout"],
  "projectSpawnTargets": { "release-audit": "scout" },
  "general": { "spawn": ["scout", "review", "docs-audit", "release-audit"] }
}
```

You can start `docs-audit` right away. Subagents can start it only if their `spawn` list names it, as `general` does here.

### Let projects define profiles

A trusted project can define its own profiles only if you list an upper limit for them in `projectRoleCeilings`. With the settings above, a project can add this profile, which can't have more than `scout` has:

```json
{
  "customProfiles": {
    "release-audit": {
      "ceiling": "scout",
      "description": "Project release evidence audit",
      "prompt": "Independently inspect the supplied release evidence and report gaps.",
      "tools": ["read"],
      "skills": [],
      "spawn": [],
      "coordination": []
    }
  }
}
```

For other subagents to start it, you also need to register the name in `projectSpawnTargets` and add it to the parent's `spawn` list, as shown above. **Registering a name covers every project you trust.** Each one can give that name its own instructions.

A project can also change one of your custom profiles, for example `"docs-audit": { "prompt": "Audit this project only." }`. That entry has no `ceiling`.

## Models

A subagent uses your current model and effort. To let it use others, grant each one exactly, with its provider, model ID and effort. The names here are examples:

```json
{
  "implementation": {
    "models": [
      { "provider": "your-provider", "id": "planning-model", "effort": "high" },
      { "provider": "your-provider", "id": "implementation-model", "effort": "medium" }
    ],
    "model": { "provider": "your-provider", "id": "planning-model", "effort": "high" }
  }
}
```

- `models` is a complete list of up to 64 entries. Once you set it, your current model works only if it is listed too. `[]` allows none.
- `effort` is `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`, and the model has to support it.
- Models must already work in your Pi session, and stay within its scoped models if you use those. Subagents sign in through your session, and no keys are copied into task files.
- If a model isn't available, the task fails. It doesn't switch to another one unless you set up a fallback chain.
- Virtual models can't be used. If your session has one selected, give the profile its own `model` or `fallback`.

### Fallback chains

`fallback` lists models to try in order. Each one also has to be in `models`:

```json
{
  "general": {
    "models": [
      { "provider": "your-primary-provider", "id": "primary-model", "effort": "high" },
      { "provider": "your-backup-provider", "id": "backup-model", "effort": "medium" }
    ],
    "fallback": [
      { "provider": "your-primary-provider", "id": "primary-model", "effort": "high" },
      { "provider": "your-backup-provider", "id": "backup-model", "effort": "medium" }
    ]
  }
}
```

**Every provider in the chain can receive the subagent's whole conversation**, including tool results. Failed requests can still cost money.

- The subagent starts with the first available model in the chain, whatever your session is using.
- Temporary errors and used-up quota or credit are retried twice on the same model, then the next model takes over. Sign-in errors, denied permissions, invalid requests and refusals stop the task.
- The subagent stays on the model it switched to, including after a resume. Completed tool calls aren't run again.
- When every model has failed, the task fails. To try again, ask Pi to use `delegate_coordinate` with `reset_fallback` on the task and then resume it.
- A task that names a `model` uses only that model, unless it also sets `"fallback": true`. It then starts at that model's place in the chain.
- `"fallback": false` turns the chain off. A project can do that or remove models from the chain, but can't add or reorder them.

Without a chain, a subagent still retries a temporary error twice before it fails.

### Prewalk

`prewalk` plans on one model and implements on another. After the first successful `edit` or `write`, the same conversation switches once to the model you name:

```json
{ "prewalk": { "provider": "your-provider", "id": "implementation-model", "effort": "medium" } }
```

Set it on a profile, next to `models`, and grant that model there. It can't be combined with `fallback`, and it doesn't apply to a task that names its own `model`.

## Limits

Set these under `scheduling`. A project or a single task can only lower them.

| Setting       | Default |  Maximum | Meaning                                                       |
| ------------- | ------: | -------: | ------------------------------------------------------------- |
| `concurrency` |      16 |       16 | Subagents running at once                                     |
| `queue`       |      32 |      256 | Tasks waiting to start, in order                              |
| `batch`       |      16 |       64 | Tasks in one call                                             |
| `depth`       |       2 |        4 | Levels of subagents. `1` turns nesting off                    |
| `spawns`      |       8 |       32 | Subagents one subagent can start                              |
| `requests`    |     200 |     1000 | Model requests per run, including retries and compaction      |
| `tools`       |     500 |     1000 | Tool calls per run                                            |
| `deadlineMs`  |       0 | 86400000 | Time per run, including time in the queue. `0` means no limit |

```json
{ "scheduling": { "concurrency": 4, "deadlineMs": 1800000 } }
```

A "run" is the first start or one resume. Each resume gets a new allowance of requests, tool calls and time, but not of `spawns`.

- **Requests and tool calls.** At 80% the subagent is told to start wrapping up. Near the limit it can only report what it has, and the result is marked `partial`. If it goes over, the task is cancelled.
- **Deadline.** The task and its subagents are paused, not cancelled. Calls in progress are stopped, so a build or test command can be cut off partway. The conversation is kept and you can resume it, but check for half-finished work before you do. Resume the parent first, then each subagent you want to continue.

A tool or provider that doesn't respond to a stop request holds its slot until it returns.

## Compaction

Subagents compact their conversation when it gets long, using the `compaction` settings in `~/.pi/agent/settings.json` and in a trusted project's `.pi/settings.json`, the same as your session. This example keeps one model with a 1M context at about 300k:

```json
{
  "compaction": {
    "modelOverrides": {
      "<provider>/<model-id>": { "reserveTokens": 700000, "keepRecentTokens": 40000 }
    }
  }
}
```

A subagent that is almost out of requests skips compaction so that it can still report.

## Tools from other extensions

Subagents don't load your other extensions. `general` can be allowed to call specific tools that your session already has:

```json
{ "general": { "leafTools": ["docs_lookup"] } }
```

**Review the tool's code before you list it.** You are vouching that it never calls other Pi tools and never changes the session, its model or its tools. The extension can't check that. A listed tool runs with your session's full access, and nothing sandboxes it.

Listed tools work only in your session's own directory. These are always refused: tools that declare they call other tools, hidden tools, replacements for built-in tools, and this extension's own tools.
