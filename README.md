# File Bundles

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-file-bundles)](https://github.com/mnaoumov/obsidian-file-bundles/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27file-bundles%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/file-bundles) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-file-bundles?label=Obsidian)](https://github.com/mnaoumov/obsidian-file-bundles/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-file-bundles)

Lets a file declare which files and folders belong with it, then moves, renames, duplicates and deletes them together as one bundle.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-file-bundles/blob/HEAD/images/films/move-bundle.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-file-bundles/HEAD/images/films/move-bundle.png"><img src="images/films/move-bundle.gif" alt="A note that declares a bundle is moved into the Archive folder, and unlocking it shows its assets folder arrived there with it" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- Declare a bundle in the main file's own properties (the YAML frontmatter at the top of the note), whatever its files are called.
- Bundle any file, even an HTML page, a PDF or an image, through a sidecar note.
- Move, rename, duplicate or delete the main file, and the whole bundle goes with it.
- Keep the File Explorer tidy: a locked bundle shows only its main file, and its files stay linkable.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/file-bundles) and enable it.
2. Add a `file-bundles` property to a note, listing the files and folders that belong with it, such as `files: ["[[./diagram.png]]"]`.
3. Move the note in the File Explorer: the files it declares move with it.

The documentation is an interactive demo vault, with buttons that run each command on its sample bundles. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-file-bundles/), with nothing installed.
2. Running the `File Bundles: Open demo vault` command, on desktop.
3. Downloading `file-bundles-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-file-bundles/releases).

## Feature tour

### Declaring a bundle

A `file-bundles` property of the main file names the files and folders that belong with it, as links or paths. Every path is explicitly relative (`./`, travels with the main file) or rooted (`/`, stays put), so nothing is guessed from a naming convention.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-file-bundles/blob/HEAD/images/screenshots/screenshot-desktop-3.png"><img src="images/screenshots/screenshot-desktop-3.png" alt="A file declares what belongs with it, in its own properties" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Declaring a bundle](https://mnaoumov.dev/obsidian-file-bundles/guides/declaring-a-bundle/)

### Sidecar notes

A file that cannot carry properties, such as an HTML page, a PDF or an image, gets a sidecar note that declares the bundle on its behalf and names the file as its `main`. Right-click the file and choose **Create bundle sidecar** to have one made.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-file-bundles/blob/HEAD/images/screenshots/screenshot-desktop-4.png"><img src="images/screenshots/screenshot-desktop-4.png" alt="A sidecar bundles a file that cannot carry properties" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Declaring a bundle](https://mnaoumov.dev/obsidian-file-bundles/guides/declaring-a-bundle/)

### Locking and unlocking

A bundle is locked by default: its files are hidden in the File Explorer and follow the main file wherever it goes. Unlock it and they come back as independent files, dimmed, and nothing propagates until you lock it again.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-file-bundles/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="Unlock a bundle and its dependents come back, dimmed" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Locking and unlocking](https://mnaoumov.dev/obsidian-file-bundles/guides/locking-and-unlocking/)

### Duplicating and deleting

Duplicating a bundle copies its files too and rewrites the copy's declaration to name them, unlike Obsidian's **Make a copy**. Deleting it trashes everything it declares, except a file another bundle also claims.

More: [Bundles](https://mnaoumov.dev/obsidian-file-bundles/guides/bundles/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-file-bundles/): the demo vault as a website, one guide per feature.
- [Bundles](https://mnaoumov.dev/obsidian-file-bundles/guides/bundles/): what a bundle is, and the commands that show, duplicate and delete one.
- [Declaring a bundle](https://mnaoumov.dev/obsidian-file-bundles/guides/declaring-a-bundle/): the keys, the path forms and sidecar notes.
- [Locking and unlocking](https://mnaoumov.dev/obsidian-file-bundles/guides/locking-and-unlocking/): what a locked bundle does, and what unlocking keeps.
- [Settings](https://mnaoumov.dev/obsidian-file-bundles/guides/settings/): the declaring property, excluded paths, and what a locked bundle does.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `file-bundles`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-file-bundles/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-file-bundles/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-file-bundles/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-file-bundles).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `File Bundles` differs |
| --- | --- | --- |
| [`Att Meta Map`](https://community.obsidian.md/plugins/att-meta-map) | Attachment companion notes; file-metadata properties; source-property mapping | Different scope: bundle file operations and locked visibility; no metadata extraction |
| [`Attachments Library`](https://community.obsidian.md/plugins/attachments-library) | Sidecar note per attachment in a mirrored library folder; PDF, DOI and ISBN metadata; sidecar follows renames and deletes | Different direction: the declared group follows its main file; no metadata or automatic sidecars |
| [`Custom Attachment Location`](https://community.obsidian.md/plugins/obsidian-custom-attachment-location) (my plugin) | Per-note attachment destination; folder follows note | Broader grouping: any file can declare any set of files/folders |
| [`Depends`](https://community.obsidian.md/plugins/depends) | Note dependencies declared in properties; graph links | Different effect: moves and deletes the declared files themselves |
| [`Documents Bundle`](https://community.obsidian.md/plugins/documents-bundle) | Note-as-folder bundles; assets directory; captures attachments; folder follows note | Broader grouping: arbitrary declared files/folders; no fixed layout or new-attachment capture |
| [`Media Sidecar Tools`](https://community.obsidian.md/plugins/media-sidecar-tools) | Ctrl-click media sidecars; optional explorer hiding | Different grouping: the sidecar declares a group of files; file operations act on the group |
| [`Nested Notes`](https://community.obsidian.md/plugins/nested-notes) | Drag-and-drop note nesting in a dedicated view | Alternative UI: keeps File Explorer; declared grouping controls its rows |
| [`Note Companion Folder`](https://community.obsidian.md/plugins/note-companion-folder) | Per-note attachment folder named after the note; reveal it by ribbon, command or menu | Broader grouping: any declared files/folders; moves, renames and deletes them with the main file |
| [`Sidecars`](https://github.com/awesym/obsidian-sidecars) | Unlisted; companion notes for attachments; orphan cleanup; explorer hiding | Alternative grouping: declarations, not matching names; any number of files/folders |

Last searched for similar plugins on 2026-11-22.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-file-bundles/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `File Bundles: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in. `File Bundles: Request a feature` opens the feature request form with the plugin version filled in, and `File Bundles: Start a discussion` opens a new question in the repository's Discussions.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-file-bundles/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
