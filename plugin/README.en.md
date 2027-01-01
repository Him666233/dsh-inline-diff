# Inline Diff

[中文](README.md) | English

> **Originality notice (important)**: This project is **an entirely original work**. It has **no relationship whatsoever** with [JanEickholt/dsh-inline-diff](https://github.com/JanEickholt/dsh-inline-diff) **or any other plugin, repository, or project with the same or a similar name**. This project did not reference, copy, or port any of those projects; the implementation approach, module split, code organization, and final rendering are completely different. Any similarity in part of the functionality (inline diff display in conversations) is **coincidental** — this project only discovered the same-named/similar project when searching for similar plugins after the implementation was already complete. This project is **not** a derivative work, a re-creation, or a fork of any other project.

DeepSeek Harness plugin: renders inline diff cards in place for every `edit` / `write` / `str_replace_editor` call in the conversation, automatically detects the file language (57 languages) and applies red/green-safe syntax highlighting, and provides side-by-side comparison, inline character-level highlighting, moved-block and passive line-number annotations, and Read range display; command, search, web, and generic tool calls can also switch to the expanded style (IN/OUT open by default), and command and tool cards color their input/output status per segment. **Since 1.3.0 the UI and documentation are fully bilingual (Chinese / English), with an independent language switch on the settings page; since 1.4.0 the default is “Follow DSH” with card/output/dialog motion; since 1.4.1 tools added by third-party plugins (dsh-ssh's `ssh_*`, MCP-bridged tools, etc.) join the expanded style automatically and an extra-readable-folders setting for files outside the workspace is available; since 1.5.0 the plugin is adapted to DSH 0.4.0 (tool catalog via `ctx.tools.getAll()`, multi-directory workspace environments, multi-file `apply_patch` diff cards) and its update panel uses DSH's official `pluginManager` update channel (`listVersions` / `updateBundle`), shared by Desktop and Web.**

- **Author**: [Him666233](https://github.com/Him666233)
- **Repository**: [Him666233/dsh-inline-diff](https://github.com/Him666233/dsh-inline-diff)
- **License**: MIT
- **npm**: `@him666233/dsh-inline-diff`
- **Current version**: 1.5.0

> “Expanded style / Expanded” in the settings means the expanded, flat, transparent output style of modern coding agents; the project contains no third-party product brand names.

## Compatibility

- **DSH version range (`engines.dsh`)**: `>=0.4.1-alpha.2 <0.5.0` (floor 0.4.1-alpha.2, capped at `<0.5.0`)
- **Tested versions**: `0.4.1-alpha.2` (Web profile re-check: plugin loading, `/dsh-inline-diff/api/ping` and `/tools`, all 20 file cards `ok` when replaying a historical session, 10 Read range chips, all 24 enhanced rows `ok` in expanded mode); `0.4.0-rc.2` (Web profile: plugin loading, official update check, `/tools` returning 77 tools including every `ssh_*`, `ssh_exec` / `ssh_list` / `ssh_upload` and `win_bash` expanded rows, multi-file `apply_patch` diff cards, Read range chips, and live expanded/native setting toggles); Windows 11 (Node 24.24.0) passes `npm run check` and all 204 tests on real hardware; macOS is covered by code-level audit plus the three-platform CI matrix (no real hardware); Desktop and Web share the same official `pluginManager` Remote update chain (desktop app not restarted for a re-test in this round)
- Outside the `engines.dsh` range, the DSH loader refuses to load the plugin and never silently runs an unverified version
- Tools added by third-party plugins (dsh-ssh's `ssh_*`, MCP-bridged tools, etc.): as long as the Host exposes them globally and they have no view of their own, they join “Other tool calls” automatically; when a tool ships its own view, this plugin steps aside. The catalog comes from the Host's read-only `/dsh-inline-diff/api/tools` route (1.5.0 reads it through `ctx.tools.getAll()` and unions active Agent scopes, keeping the legacy `definitions()` / `schemas()` fallback) and refreshes every 30 seconds or when the window regains focus. These rows reuse the existing “Other tool calls” settings; no new setting is added
- If the desktop app and the Web UI use different profiles, the plugin must be installed separately in each
- Does not shadow the tool-call entries of `conversation.chat.node` (the official Tool layer owns that entry and declares the `tool.call.toolview` sub-slot, and declaring it again throws); tool rows are taken over through keyed `tool.call.toolview`: built-in rows follow the settings, third-party tools are taken over by the dynamic fallback (1.5.0 reads them through `ctx.tools.getAll()` and unions Agent scopes), and any remaining tools that cannot be taken over (expanded style not enabled, registration failed, etc.) keep the official generic row
- Does not take over slots from startup-animation plugins; animation keyframes use a separate namespace (`dsh-inline-diff-*`), and the Read range observer only reacts to Read-row-related DOM changes, avoiding contention with startup animations for the main thread
- Coexists with third-party themes: keyed `tool.call.toolview` uses priority `-100` to avoid duplicate-key conflicts with theme plugins that also register tool views (e.g. claude-style registers at `-1`); card headers carry an `aria-haspopup="false"` exemption and only respond to real user gestures, so a theme replaying a synthetic click when its fold animation ends cannot turn “Expand / Trace / file path” clicks into a card collapse

## Installation

Install from npm in DSH (recommended):

```bash
dsh plugin add @him666233/dsh-inline-diff
```

You can also install it from the DSH Web UI under **Plugins → Add plugin** by entering the package name directly. If the desktop app and the Web UI use different profiles, install in each; refresh the page or restart DSH after the plugin loads. The npm package name is written both in this package's `cordis.patch.yml` (the bundle plugin's module name) and in `client.js` (the browser module id) — never change just one of them.

Other installation methods (the older methods remain available):

- **Local directory / offline install**: hand this directory (`plugin/`) to DSH under **Plugins → Add plugin** (enter the absolute path), or extract `dsh-inline-diff-<version>-plugin.zip` from a Release and select the extracted `plugin/` directory;
- **Manual link (development/debugging)**: see below;
- **Upgrade**: `dsh plugin add @him666233/dsh-inline-diff@<version>`, or uninstall and reinstall from the plugin page; **uninstall**: `dsh plugin remove @him666233/dsh-inline-diff` (or uninstall from the plugin page). Do not keep a link copy and an npm copy in the same profile.

For local development or offline install, install this directory (`plugin/`) as a local plugin, or link it manually:

```bash
cd ~/.dsh/profiles/<profile>
pnpm add link:/absolute/path/to/dsh-inline-diff/plugin
```

Then add the following to the profile's `package.json`:

```json
{
  "dependencies": {
    "@him666233/dsh-inline-diff": "link:/absolute/path/to/dsh-inline-diff/plugin"
  },
  "dsh": {
    "profile": {
      "bundles": ["@him666233/dsh-inline-diff"]
    }
  }
}
```

## Features

- Multi-file `apply_patch` diff cards (new in 1.5.0): reads update/delete/move context hunks from `meta.diffs` and rebuilds Add File content from the patch argument; multi-file patches group hunks by file with their own path, +/- stats and file label, and detect the language from the first real path; single-file patches locate line numbers from the current file while multi-file patches mark them pending;
- Per-edit inline diff for edit / write / str_replace_editor with exact old/new line numbers (`apply_patch` is also taken over by the “File-change cards” option); each change carries an OLD / NEW legend above its gutter (strictly aligned with the gutter; changes with line numbers on only one side, such as a new file, show only that side), removed lines' old numbers are tinted red and added lines' new numbers tinted green and bolded;
- Compact gutter and clearer card borders: content is inset and code starts further left, while added/removed color bars still run edge to edge;
- Inline character-level highlighting that marks only genuinely changed fragments in deep red/deep green; whitespace and punctuation shared by both sides of a replacement merge into the change region to form one continuous highlight band, and isolated whitespace/punctuation differences are never falsely marked;
- Moved blocks labeled “moved to / moved from old/new Lx–Ly” (single-line moves are judged by display width and annotated only at ≥12 cells); passive line-number shifts explained as `old Lx–Ly → new Lm–Ln · line numbers shifted ±N`;
- Side-by-side dialog and whole-file comparison (backed by the Host's in-memory snapshot); Changes mode groups by change with sticky change headers, and the replay notice banner and “Before / After” bars stay fixed below the title while the scrollbar belongs only to the comparison content;
- Fixed file/change headers; when a Read row is collapsed, the actual line range appears next to the file name (disjoint ranges separated by ` · `, omitted after 4 segments), and expanding it keeps DSH's native presentation;
- Automatic file-language detection (57 languages, by extension, special filenames, and shebang first line) with a language badge in the card header and the expanded dialog (short code / full name / hidden; “Hidden” hides every badge; while badges are visible an unknown language can show a dashed badge; plain text shows a “Plain text” marker);
- Per-language syntax highlighting: code lines in inline cards and the side-by-side dialog are colored consistently; the palette is limited to the blue→purple range (hue 180°–285°) and deliberately avoids red/green/orange/yellow/magenta so it never reads as an added/removed marker; every foreground color reaches ≥ 4.5:1 contrast on the official dark/light code surfaces; when highlighting is off, or the language is unknown or plain text, it falls back to the default foreground color (following light/dark appearance);
- Four syntax-highlighting settings: on/off, language badge (short code / full name / hidden), unknown language (show / hide), and font emphasis (color + font style / color only: keywords etc. bold, comments italic); the settings page can expand to view the 57 supported languages;
- grep / glob / web_search / web_fetch share the expanded style with generic tool calls: category icon, keyword/path/URL summary, match/file/source/HTTP-status badges, and IN/OUT open by default;
- Inline diff cards and all expanded-style tool rows share the same “Trace” pill button;
- The left color bar of command and tool-call cards shows status independently for IN/OUT: IN preparing/awaiting output = theme color (pulsing), input side completed = green, input side failed = red; OUT running = theme color (pulsing, with a “Running…” placeholder), output succeeded = green, execution failed/non-zero exit = red, user aborted = warning color; failures are attributed to the input or output side by error code (falling back to whether the raw arguments form a valid JSON object when the code is missing), and the OUT segment is marked “Skipped” when the input side fails; input-side failures turn IN code red and output-side failures turn OUT code red, while normal text follows the inner tone and light/dark appearance;
- File-change, command, and other tool-call cards all use the “shell + inner” two-tone structure; the shell follows the current theme (including third-party themes) — derived colors resolve at the `body` layer, so both the official stock theme (tokens on `body`) and skin themes (tokens on `:root`) are followed correctly and no tint of the previous theme remains after switching; the inner area uses the code-block surface and matching text color of the official light/dark appearance; the three card types can each configure shell/inner tones (shell: auto / light / dark; inner: auto / light / dark / same as shell);
- Reads the host's actual light/dark appearance (light / dark / follow system); cards and the settings window automatically use readable backgrounds and text colors, so a third-party theme switching to light never produces light-on-light text; dialogs and cards are opaque surfaces and never show the wallpaper through;
- Four independent display options: file cards, command rows, other tool calls, and process folding; the settings dialog has a fixed title bar with independently scrolling content and scrollbars that hug or inset from their regions as appropriate.
- Files outside the workspace: live edit cards use the execution snapshot and show the full diff; after a restart, history replay and `str_replace_editor` can use folders explicitly authorized under “Extra readable folders (outside workspace)” in the settings page to read the current file and restore line numbers and whole-file comparison (without authorization they show only the changed hunks from tool metadata).

## Settings

Bottom of the sidebar → “Diff style”, or the DSH settings page → “Inline Diff”:

**Language (new in 1.3.0; Follow DSH is the default since 1.4.0)**:

| Setting | Options |
| --- | --- |
| Language | 中文 / English / **Follow DSH (default)** |

Changes take effect immediately without a refresh and never modify DSH's global language; the default follows DSH (Chinese when DSH is Chinese, English for other host languages). Old archives that never explicitly picked a language migrate once to Follow DSH; explicit choices are preserved. documentation language: Chinese is the default ([README.md](README.md)), and English is in this file ([README.en.md](README.en.md)). The top of the settings page also shows a prominent originality notice: this project is a fully original work and has no relationship with any same-named/similar plugin (including [JanEickholt/dsh-inline-diff](https://github.com/JanEickholt/dsh-inline-diff)).

**Version & updates (official channel since 1.5.0)**:

| Action | Description |
| --- | --- |
| Check for updates | Calls the official DSH `pluginManager.listVersions` directly (the same Remote service behind the official **Plugins** page); lists only registry versions newer than the installed one, with latest / prerelease / deprecated / incompatible badges and publish dates |
| Update | Calls the official `pluginManager.updateBundle`; the official manager checks that the target exists, declares a bundle and accepts the running DSH, then installs and returns the applied / restart-required / failure / automatic-restore outcome; Desktop and Web share the same official implementation |
| Caveat | Local-directory / link / Git installations are not registry packages; the official channel returns `not-updatable` and points to reinstalling through the official Plugins page. Only newer versions are offered (no rollback or same-version reinstall). The plugin no longer ships `/update/*` Host routes, directly queries npm, or spawns the CLI |

Four display styles:

| Setting | Expanded / Unfolded | DSH native |
| --- | --- | --- |
| File-change cards | This plugin's inline diff cards | The official file-mutation row |
| Command rows | Flat command row with IN/OUT open | The official bash / pwsh / win_bash row |
| Other tool calls | Generic/details/search/web tools open IN/OUT | The official cards |
| Process folding | Writes the DSH verbose preference | Keeps your existing preference |

When “Other tool calls → Expanded” is enabled while “Process folding” is still DSH native, the plugin automatically switches it to “Unfolded”; otherwise completed tool rows would be hidden by DSH folding groups.

**Extra readable folders (outside workspace, 1.5.0 compatible with DSH 0.4.0 environments)**:

| Setting | Description |
| --- | --- |
| Extra readable folders | Folders explicitly added by the user (at most 12), used only by history replay / `str_replace_editor` to read the current file outside the workspace and restore line numbers and whole-file comparison; the list is stored by the Host (`$DSH_HOME/dsh-inline-diff/read-roots.json`, shared by profiles with the same DSH_HOME), filesystem roots are rejected, and card style, language and motion are unchanged |

Syntax highlighting and language badge (independent of the table above):

| Setting | Options |
| --- | --- |
| Syntax highlighting | On / Off |
| Language badge | Short code / Full name / Hidden |
| Unknown language | Show “Unknown” / Hide |
| Font emphasis | Color + font style / Color only |

Settings are saved in localStorage (`dsh-inline-diff.settings.v5`); old v4 / v3 / v2 values are migrated automatically and the old keys are removed. The default UI language is “Follow DSH”.

## Data and limitations

By default the plugin itself makes no network requests and has no telemetry, and the client uses no `innerHTML` / `dangerouslySetInnerHTML` / `eval`; the only exception is when the user explicitly clicks “Check for updates / Update”, where the official `pluginManager` Remote accesses the registry and installs under its existing security policy. The plugin no longer directly queries npm or invokes the local CLI, and those requests never include session content, file content, keys or device information. The Host keeps only the before/after text needed for display in in-memory snapshots (LRU: at most 240 entries, 4 MB per side, plus a 64 MB total cap) and never writes it to disk; the Host read-only APIs are protected by the DSH browser trust boundary (`connection` admission, falling back to a local loopback fence when that service is unavailable); display reads are limited to registered workspaces (including all directories of their 0.4.0 environment) or folders explicitly authorized on the settings page, with a 1 MB request-body cap, JSON-only bodies, a 10-second request-read timeout, a 15-second file-read timeout, and an 8-concurrent-read limit. Very large files and very long single lines have a materialization budget on the browser side (200k lines / 1,000,000 characters per line); beyond it the plugin automatically degrades to changed hunks with a reason notice and never freezes the page. The Host saves snapshots only for `edit` / `write`, while `str_replace_editor` and `apply_patch` show the changed hunks from tool metadata and try to locate line numbers (`apply_patch` rebuilds Add File content from the patch argument and does not locate line numbers for multi-file patches) — their cards and the expanded dialog use a dedicated “this tool call keeps no execution snapshot” notice (not history-replay wording); after an app restart, history replay is likewise explained in the expanded dialog. In extreme cases the plugin falls back step by step: “snapshot → current-file read → tool-metadata changed hunks → explicit explanation”; the UI language, settings storage, and syntax highlighting also have Chinese / default-value fallbacks, so the final outcome is a readable explanation rather than a silent failure. History-replay line numbers are located again in the current file; if the file has since changed and the hunk cannot be located uniquely, “line numbers pending” is shown and the dialog explains that only the changed hunks can be shown. The same card shows the execution snapshot of that edit and does not refresh as the file changes later; the full display behavior (snapshot semantics, refresh rules, line-number legend, dialog layering and scrolling, performance notes) is documented in the repository's [docs/display-behavior.en.md](https://github.com/Him666233/dsh-inline-diff/blob/main/docs/display-behavior.en.md).

Motion: tasteful animations only cover running-card mount, output arrival and dialog opens; historical replay and settled cards render their final state immediately, and everything is disabled when the OS “reduce motion” preference is on.

Version & updates: the panel shares the official Plugins page channel and lists only registry versions newer than the installed one; local-directory / link / Git installations are not updated in place (official `not-updatable`); rolling back or reinstalling the same version remains an official Plugins page / CLI operation; whether a restart is required is decided by the official `PluginUpdateResult` (`application` / `restartReason`), and the plugin no longer adds its own version allow-list or signature check.

For the full documentation, internal architecture, and known limitations, see the repository's [README](https://github.com/Him666233/dsh-inline-diff/blob/main/README.en.md).

## License

MIT © 2026 [Him666233](https://github.com/Him666233)
