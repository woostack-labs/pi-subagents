# Subagent Profiles

Run `/subagent-profiles` to see what each profile can do and to change it. The screen edits the files described in [Configuration](configuration.md), which also explains each setting. It opens read-only, and looking around never changes anything. Outside the terminal interface, the command prints the profiles as JSON.

![Subagent Profiles with the General profile selected.](images/subagent-profiles.svg)

_Drawn from the real screen with sample data._

## Look around

| Key    | Action                                                     |
| ------ | ---------------------------------------------------------- |
| ↑ / ↓  | Move through profiles or settings                          |
| Tab    | Switch between the profile list and the settings           |
| 1 to 4 | Jump to **Profile**, **Model**, **Access** or **Advanced** |
| Enter  | Open the selected setting                                  |
| j / k  | Scroll                                                     |
| e      | Edit                                                       |
| Esc    | Go back, or close                                          |

The tools shown are the most a profile can have. A task gets the ones that are also turned on in your session, which you can see under Details in [Subagent Hub](hub.md).

## Edit

Press `e`, then choose **Global operator settings** for every project, or **Trusted project settings** for this one. Project settings are available only if you already trust the project in Pi, and can only narrow the global ones.

Each change is saved as soon as you make it and shows **Saved · verified** when it is on disk. Edits apply to new tasks. Removing a permission can also stop a running task from using it.

- **Lists** such as tools and skills: Space or Enter turns the selected item on or off. **Reset … to inherited** goes back to the value underneath. An empty list allows nothing.
- **Description:** Enter saves.
- **Instructions:** submit to save. Tab keeps your text as an unsaved draft so you can look at another profile, and **Resume … draft** brings it back. Esc discards the text you are typing.

Drafts are kept only while the screen is open. You are asked before one is discarded.

## Models

**Models** lists the profile's [fallback chain](configuration.md#fallback-chains). The first row is the default and the rest are tried in order. A model your session can't use is marked `⚠ unavailable` or `⚠ restricted`, and you can still move or remove it.

| Key                         | Action                                                  |
| --------------------------- | ------------------------------------------------------- |
| ← / →                       | Preview another effort. Enter saves it, Esc discards it |
| Enter                       | Replace the model                                       |
| Shift+↑ / Shift+↓, or [ / ] | Move it earlier or later                                |
| x or Delete                 | Remove it. Removing the last one turns the chain off    |
| f                           | Add a fallback                                          |

Adding or replacing a model in global settings also grants it, so tasks can ask for it by name too. Removing one from the chain keeps the grant, which you can remove under **Advanced**. In project settings you can only remove models.

In the model picker, type to search and press Tab to change provider. Enter opens the effort choices, and Enter again saves. F1 shows full details and why any models are hidden. Ctrl+R rereads the models Pi already knows about, without contacting providers.

## Advanced

**Advanced** has [prewalk](configuration.md#prewalk), exact model grants, creating, copying and deleting profiles, resetting a profile, and letting [projects define their own](configuration.md#let-projects-define-profiles). Changes to profiles themselves ask you to review before saving.

You can't delete a bundled profile, or one that is still in use by a task or named elsewhere in your settings. Remove those references first. Other projects aren't checked.

## If a save fails

- **Not saved:** nothing was written, and later changes wait. **Retry** tries again. **Revert** drops the unsaved changes and keeps everything already saved.
- **Reload required:** the file or the project's trust changed while you were editing. **Reload** reads the files again and drops your unsaved changes. It never overwrites or merges the other edit.

Avoid editing `delegation.json` in another program while a save is running. The screen checks for changes just before it writes, but can't lock the file. It refuses to write to a symlink.
