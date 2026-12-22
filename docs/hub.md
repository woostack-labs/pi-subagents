# Subagent Hub

Run `/subagent-hub` to watch your subagents, read their conversations and steer or stop them. Closing it doesn't stop any work. Outside the terminal interface, the command prints the task list.

![Subagent Hub with 48 tasks: the task list on the left and the selected conversation on the right.](images/subagent-hub.svg)

_Drawn from the real screen with sample data._

The task list is on the left and the selected conversation is on the right. On narrow terminals the conversation takes the full width. Tab switches between three views:

- **Thread** shows the conversation and follows new output. Scroll up to stop following, and press End to follow again.
- **Details** shows the result, saved files, tools, limits and usage.
- **Tools** shows the full arguments and results of every tool call.

## Keys

| Key                          | Action                                         |
| ---------------------------- | ---------------------------------------------- |
| ↑ / ↓                        | Select a task, or an earlier generation of one |
| j / k                        | Scroll one line                                |
| Ctrl+u / Ctrl+d, PgUp / PgDn | Scroll a page                                  |
| Home / End                   | Go to the top / latest output                  |
| Tab                          | Next view                                      |
| /                            | Filter the task list                           |
| Ctrl+O                       | Expand or collapse tool output in the thread   |
| Enter                        | Steer the selected task                        |
| m                            | Send a message to the task's inbox             |
| x, then y                    | Stop the task and everything it started        |
| w                            | Wait up to a second for it to finish           |
| p                            | Park a finished task                           |
| ?                            | Help                                           |
| Esc or Ctrl+C                | Cancel, go back, or close                      |

Keys you have changed in Pi's settings work here too, and the footer shows the ones in use. The mouse wheel scrolls in fullscreen mode only.

## Steer a task

The line under the conversation says whether you can steer the selected task. Only running tasks can be steered. Press Enter, type your message and press Enter again. The message goes to the task you started from, even if the selection changes. If that task ends first, nothing is sent and your text stays until you press Esc.

The Hub can't give a finished task new work. Ask Pi to [resume or follow up](usage.md#work-with-an-existing-task) instead.

## Usage

The bottom row shows the selected task's usage, model and effort:

```text
↑12k ↓3.1k R40k $0.042 41.2%/200k        anthropic/claude-opus-4-5 · effort high
```

This is input, output, cache reads, cost, and context used. It covers that task only, not the subagents it started. `≥$` means that some failed requests didn't report a cost.

## Pinned widget

A short summary stays above the editor once the first task starts.

![The pinned Subagents widget with 16 running and 32 queued tasks, and a smaller version that shows one failure.](images/subagent-widget.svg)
