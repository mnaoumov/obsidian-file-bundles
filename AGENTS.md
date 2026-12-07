# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-file-bundles/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-file-bundles/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## Overview

`File Bundles` lets a file **declare** which files and folders belong with it, and then treats the main file plus its dependents as one **bundle**: locked by default, so the dependents are hidden in the File Explorer and a move, rename or delete of the main file carries them along. Unlocking splits the pieces back into independent files.

Idea captured from a `Discord` exchange with `rakudo` (2026-08-24 to 2026-08-26). The prior-art gate swept the 7,119-entry community registry on 2026-08-30: nothing implements declared dependencies with propagating file operations. Everything near it is one of three narrower things — a folder-convention container (`documents-bundle`), a filename-convention sidecar manager (`awesym/obsidian-sidecars`, `media-sidecar-tools`), or display-only nesting and hiding (`nested-notes`, `explorer-hider`). `depends` declares dependencies in frontmatter but has no filesystem behavior at all, which is why its declaration shape is worth copying and its scope is not.

**This generalizes what `Custom Attachment Location` does as a special case.** Every plugin near this idea hard-codes "a note and its attachment folder". `Custom Attachment Location` answers exactly one question — what is the desired location for a note's attachments — and models no hierarchy and no dependency. The general concept is a different plugin, which is what this is.

## Current state

**Released and listed.** 1.0.0 shipped on 2026-09-30 and is live in the community directory at <https://community.obsidian.md/plugins/file-bundles>; its automated review passed with no manifest or README finding. 2.0.0 followed on 2026-10-18: a major only because the excluded-paths setting moved to `@mnaoumov/obsidian-lib` 5.0.0 path matching (globs, case-insensitive, regex flags), which can stop an existing exclusion from matching; its CHANGELOG section opens with the migration note. 3.0.0 followed on 2026-10-24, a major only for the move to `@mnaoumov/obsidian-lib` 6: a plugin on lib 6 and one on an older lib no longer see each other through the shared plugin-API registry, so the author's plugins built on it released together. The declaration parser, the bundle index, the transactional operations and the display-only File Explorer hiding are all in place, wired together, and covered by unit tests at 100% plus five behavioral integration suites (move, rename, delete, unlock, duplicate). `README.md` and the demo vault describe what the plugin actually does.

**All four bundle operations are built.** Duplicate was the last of them, and it waited for `VaultTransaction` to gain a `copy`: `create()` takes a `string`, so the alternatives were the hand-rolled rollback this plugin's invariants forbid, or a command silently correct for notes and lossy for every attachment. Unlike the other three it reacts to no vault event, because Obsidian raises none for a duplication — it is a command of this plugin's own, and it deliberately does not consult the unlocked list, since nothing happens to the original bundle at all.

**A sidecar can be created from the File Explorer or a command.** On a non-markdown file that no bundle claims, `createBundleSidecar` writes `<base name> bundle.md` beside it carrying only an anchored `main`, through `VaultTransaction.create`, and the command opens it. The name is chosen by `planBundleSidecarPath`, and the invariant on sidecar names below is why it is never `<file>.md`. A note is refused (it declares inline), and so is any file a bundle already owns or claims. The idea came from `Media Sidecar Tools` (MIT); no code was taken from it.

## The declaration

One mechanism, two uses: a `file-bundles` frontmatter key in a markdown file.

```yaml
---
file-bundles:
  main: "[[./alpha.jpg]]"        # omit when the declaring note IS the main file
  files:
    - "[[./assets/diagram.png]]" # explicitly relative to the declaring file
    - "[[/shared/logo.png]]"     # explicitly rooted at the vault root
    - "[./notes.pdf](./notes.pdf)"
  folders:
    - ./assets
    - /shared/brand
    - "[[./assets/alpha/!]]"     # a folder named by its folder note
  renameDependents: false        # per-bundle override of the plugin-level default
---
```

- **The frontmatter key is the marker, never the file name.** A markdown main declares inline; a binary main gets a sidecar note carrying the same key with an explicit `main`. `main` defaults to the declaring file, so both are one code path.
- **`files` holds links, in either syntax.** Obsidian's own cache indexes both in frontmatter, wikilinks and markdown links alike, and emits them under dotted nested keys (`file-bundles.files.0`) — measured, see below, and no longer dependent on `Frontmatter Markdown Links`. What it does *not* preserve is the anchoring: its rename bookkeeping rewrites an entry into its own shortest-path style and strips the `./` / `/` prefix, which is why this plugin re-anchors the declaration rather than trusting the rewrite.
- **`folders` accepts an explicit path or a folder-note link.** Obsidian has no folder link, so a path is the form that always works and this plugin rewrites it off `vault.on('rename')` for a `TFolder`. A link to a folder's folder note survives renames for free and is how the owner's own vault is organized, so both are supported. A link means the folder because it is under `folders`; the same link under `files` would mean the note itself.
- **Every path is explicitly relative (`./…`) or explicitly rooted (`/…`).** A bare `assets/alpha` is rejected, not guessed at: a sidecar can live anywhere, so the base is genuinely ambiguous and Obsidian's shortest-path resolution would silently pick one.
- **An entry that resolves to the vault root, or above it, is rejected too.** `normalizePath()` — the `@mnaoumov/typescript-lib/path` one, which is `posix.normalize`, not Obsidian's — leaves a folder path as written: it keeps a trailing slash, answers `.` for an empty remainder and `..` for a climb past the top — so `/` reached the rest of the plugin as the vault ROOT, `/shared/brand/` named no folder the vault has, and `../..` named a path outside the vault altogether. `normalizeResolvedPath()` settles the canonical form once, for `main`, `files` and `folders` alike, and reports `EntryIsTheVaultRoot` / `EntryIsOutsideTheVault` like any other malformed entry. Rejecting it for one key only would have left the same hazard live one line over.
- **`main` and the declaring note are implicit members** and are never listed.

## Architecture

Four layers. The bottom three carry all the correctness risk and are unit-testable with no DOM and no `App`.

- `src/bundles/bundle-declaration.ts` — parse and write the `file-bundles` key: both link forms, the mandatory `./` / `/` prefix, folder paths vs folder-note links, the implicit-`main` rule. Link handling goes through `@mnaoumov/obsidian-lib/link` (`hasLeadingDot()` / `hasLeadingSlash()`), never a local regex. Folder notes resolve through `@mnaoumov/obsidian-lib`' `resolveFolderNoteConfig({ app })` / `resolveFolderNote` with `FolderNoteLocation.Auto`.
- `src/bundles/bundle-index.ts` — `mainPath` to members, and the reverse `memberPath` to the mains claiming it (a SET, because a shared dependent is the case the delete rule turns on). Pure: no `App`, no events.
- `src/bundles/bundle-index-component.ts` — keeps that index current off `metadataCache.on('changed')` and the vault's create/rename/delete events, and reports a bundle's own file moving or going **before** it updates itself.
- `src/bundles/bundle-operations.ts` — the planners (pure, so every propagation rule is testable without a vault) and the executors, over `@mnaoumov/obsidian-lib`' `VaultTransaction`.
- `src/bundles/bundle-operations-component.ts` — subscribes to those pre-mutation reports and performs the operation.
- `src/bundles/bundle-explorer-component.ts` — display-only hiding in the File Explorer.
- `src/bundles/file-bundles-component.ts` — the commands and the File Explorer menu items.

## The screenshot capture suites

`src/screenshots.desktop-capture.integration.test.ts` and its `.android-capture.` twin produce the nine PNGs in `images/screenshots/` that the README gallery and the community listing show. Run them with `npm run capture:screenshots` (desktop first, then Android — they share one machine).

- **The `-capture.` infix is load-bearing.** It matches none of `@mnaoumov/obsidian-dev-toolkit`' standard project globs, so `npm run test:integration` never runs them; capturing is explicit, and folding it in would rewrite nine PNGs on every test run and dirty the tree mid-release.
- The Android leg needs the dedicated **`obsidian_screenshots` AVD at 900x1600 / density 320** — the store's exact size, so the device framebuffer needs no crop. The shared `obsidian_test` AVD cannot produce it, and resizing at runtime recreates the activity and kills the attached WebView. The `readPngDimensions` assertion in `shoot` is what stops an off-spec frame shipping quietly.
- **The desktop suite sets its dark theme with `applyObsidianTheme`, never a bare `app.changeTheme`.** `changeTheme` only schedules the config save, a second later, and a config reload that lands first drops `theme`, so a dark run could shoot every frame light and overwrite the committed set. `applyObsidianTheme` saves at once, and `captureObsidianScreenshot` then refuses a frame that has left the theme. The Android suite keeps `changeTheme`: no host watcher feeds `app.json` events on a device.
- **`labelScreenshot` needs `sharp`**, an optional peer of `obsidian-integration-testing`. Without it every frame dies at the caption step, *after* a successful capture, so the failure looks unrelated to the caption.
- **`alwaysUpdateLinks` reaches the device from the harness now.** Moving a note whose frontmatter links its own dependents otherwise raises Obsidian's "Update links" sheet, and the rename SITS THERE waiting for an answer: the main file lands in its new folder, the members never follow, and the next frame is photographed with the sheet across it. Before `obsidian-integration-testing` 17 the Android transport overwrote the `app.json` the harness had written, so every suite set the option itself; 17 fixed that, and the four in-suite workarounds are gone. `shoot` refuses to capture while any modal is open, so a regression cannot come back silently.
- **A declaring note is not a dependent and is never hidden** (`BundleIndex.isDependent`). The first frame asserts it is on screen, so its "N files on disk, M rows in the explorer" caption cannot be read as a bug.
- Both suites wait on STATE rather than sleeping — the relock landing, the marker appearing, the moved member arriving. A fixed settle passed four runs and failed the fifth.
- **The waiting happens in NODE, and that is not a style choice.** One `evalInObsidian` closure is capped at ~30 s by the transport (desktop as `commandTimeoutInMilliseconds`, Android as `scriptTimeoutInMilliseconds`), so a 60 s ceiling declared inside one — let alone the Android drawer retry's six attempts at ~5.5 s each — is a budget the cap can never honour: it dies as a bare `script timeout` on exactly the slow machine the budget was chosen for. Every long wait is a `pollInObsidian` whose `poll` reads the DOM or the vault and returns at once, with the budget in `timeoutInMilliseconds`; every settle is a Node-side `sleepInNode`, a settle being wall-clock time either way. `no-over-cap-wait-in-eval-in-obsidian` enforces this, summing every `waitUntil` and `sleep` inside a closure lexically.

## The documentation site

- **`https://mnaoumov.dev/obsidian-file-bundles/` is the demo vault, built by `npm run docs:build`** (`@mnaoumov/obsidian-dev-toolkit`'s `buildPluginDocsSite`, configured in `scripts/docs-site-config.ts`). `00 Start.md` is the index and every numbered root note a guide page, so the README's `More:` and Documentation links point at `guides/<slug>/`, the slug being the note name without its number. Rename a note and those links break.
- **`.github/workflows/build-pages.yml` deploys it** on a published release and on a manual dispatch from `main` (`gh workflow run build-pages.yml --ref main`). Pages takes its source from `GitHub Actions`. The build owns `docs/src/content/docs/index.md`, `guides/`, `vault/`, `docs/public/vault-files/` and `docs/public/og/`, all gitignored.

## Releasing on CI

- **A release is cut by `.github/workflows/release.yml`**, a `workflow_dispatch` caller of `@mnaoumov/obsidian-dev-toolkit`'s `obsidian-plugin-release.yml` in bump mode: `gh workflow run release.yml -f bump=<major|minor|patch|x.y.z>`, with `-f dry-run=true` to stop after the release script's dry run. It runs the gate and the desktop integration suite on the head of `main`, pushes the tag, publishes and attests the release, and only then fast-forwards `main`. The local entry is `npm run release` (the script was `version` until 2026-12-07).
- **The bump answers for every commit since the last tag.** The release script refuses a `patch` when a `feat` is unreleased, so pick the bump from the whole range, not from the change at hand.
- **On a `GitHub Actions` Linux runner the desktop project downloads Obsidian.** No runner has an `obsidian` on `PATH`, so `scripts/vitest-config.ts` pins `obsidianInstallerVersion` and `obsidianVersion` to `public-latest` and turns off the Chromium sandbox there, and only there. Without the pin every desktop test fails in setup with `Unable to locate Obsidian executable`. Locally nothing changes: the installed Obsidian is used.

## Invariants that are easy to break

- **Never register a `RenameDeleteHandlerComponent`.** `Advanced Rename and Delete Handler` is the single owner of rename/delete in a vault, and its `src/conflicting-plugins.ts` makes it *refuse to load* beside a plugin that owns a handler — its own header explains why competing is unwinnable, since the `runAsyncLinkUpdate` patch sits outside the registry's election and is therefore load-order dependent. This plugin moves only the dependents a bundle declares and leaves links and attachments to that one. Needing to add `file-bundles` to its `CONFLICTING_PLUGINS` list would mean this invariant was already broken.
- **Every bundle operation goes through `@mnaoumov/obsidian-lib`' `VaultTransaction`.** It is a reversible, `await using`-friendly log of vault mutations with dot-prefixed soft-delete staging that Obsidian's watcher ignores — exactly "move, rename or delete N files as one unit, or none of them". Do not hand-roll rollback.
- **Explorer hiding is display only.** `Advanced Exclude` hides files by removing them from the vault index (adapter patches, an IndexedDB projection). That is correct for exclusion and wrong here: bundle dependents must stay indexed and resolvable as link targets, which is the whole difference between a locked bundle and an excluded path. Its `src/file-tree-component.ts` is the reference this plugin follows for touching the file tree; its index-projection machinery is not.
- **The declaring note is one of a bundle's OWN files, never one of its members.** A command resolves a path through `BundleIndex.getDeclarationsOfOwnPath` — main files plus declaring notes, the `ownPaths` of `getPaths` seen from the other side — and never through the member map, which is what the delete rule's "a file two bundles declare survives either" test reads: indexing a sidecar as a member of its own bundle would make it look like a shared dependent to that rule. Until that lookup existed every command answered `no bundle declared` for the sidecar, which for a binary-main bundle is the one file of the pair Obsidian can open at all.
- **A file two bundles declare is never deleted with one of them.** `Advanced Rename and Delete Handler` already solves the equivalent for attachments through `GetRescuePathParams.survivingNotePaths`; the same shape applies.
- **Resolving a folder note never creates one.** A folder with no folder note is simply not a valid `folders` link.
- **`../` is explicitly relative, exactly as `./` is.** The library's `hasLeadingDot()` answers only for `./`, and this plugin's own re-anchoring emits `../` whenever a main file has moved away from a dependent — so treating `../` as unprefixed made the plugin reject its own output, re-infer the anchoring as rooted, and quietly stop moving that dependent. Found by the integration suite, never by a unit test.
- **The index reports a change BEFORE making it, and that ordering is the design.** `vault.on('delete')` fires after the fact and a move is followed by Obsidian rewriting the declaration, so nothing downstream can reconstruct what went with a file once the index has caught up. Do not replace the pre-mutation handlers with ordinary event subscriptions "in the right order" — that makes correctness depend on registration order between two components.
- **The vault ROOT is a folder whose path prefix is EMPTY.** `dirname` answers `.` for a file at the top of the vault, so reading that as an ordinary folder path asks whether a member starts with `./` — false for every path a vault holds — and then slices those two characters off a path that never carried them. `bundle-operations.ts` asks `toFolderPathPrefix()` for both halves, so the prefix `isUnder` matches is the prefix `rebase` cuts and the two cannot drift; `bundle-declaration.ts` and `bundle-index.ts` name the same `VAULT_ROOT_FOLDER_PATH` for their own root checks. Until this was fixed a bundle declared by a root-level note propagated to NOTHING, and no test saw it because every suite sat the bundle in `Alpha/`.
- **Every integration suite waits from NODE, not just the capture ones.** The `## The screenshot capture suites` section explains why a long wait cannot live inside one `evalInObsidian` closure; the same applies to the behavioral `*.cross-platform.integration.test.ts` suites, and it is the Android leg that proves it. The lock, move and rename suites each declared modest in-eval ceilings that summed to well under the 30 s cap and still died as `EvalCapExceededError` on the emulator at 31–33 s, because the vault operations sharing that closure — the creations, the real rename, the plugin's transactional propagation — spend most of the budget themselves. Desktop passed throughout, so the lexical sum the lint rule checks is a floor and not a guarantee: what matters is that no single closure both *acts* and *waits*. The shape is a `pollInObsidian` whose `start` performs one operation and whose `poll` reads the vault and returns at once, with a Node-side `sleepInNode` for a settle and a generous Node-side `timeoutInMilliseconds` the cap does not bound.
- **A wait names an operation's LAST write, never its first observable effect.** Every bundle operation is several writes, and the one that finishes it is the declaration rewrite that points the result at its own files: `duplicateBundle` awaits every copy — the main, the declaring note, each relative member — and only then calls `rewriteBundleDeclaration`. So a wait on the copied file merely EXISTING accepts halfway through, in a window where the copy is carrying a verbatim copy of the ORIGINAL's declaration and therefore still names the original's main and members. Desktop hides the gap; on the emulator the read lands inside it, and the suite fails at a *different* assert on each run, which is the signature of a race rather than of a wrong expectation. Wait on the content the asserts read — `content.includes('diagram 1.png')`, not `!!getFileByPath(...)`.
- **Unlocking stops PROPAGATION, not bookkeeping.** An unlocked bundle still gets its declaration re-anchored, because Obsidian strips the prefixes either way and a declaration left in that state stops parsing. The unlocked list is keyed by main path and is kept pointing at the bundle as it moves, or a moved bundle silently locks itself again.
- **No demonstration sidecar is EVER named after the file it declares.** Obsidian strips `.md` from every row it lists, so a `report.html.md` beside a `report.html` paints two rows labelled `report`, and nothing on screen says which is the main file and which the note declaring it. That is bad for a reader and worse for the claim, because this plugin's headline rule is that the `file-bundles` key marks a declaration and the file's NAME never does — a vault whose only sidecar is named after its main file reads as the naming convention `awesym/obsidian-sidecars` uses and this plugin's prior-art note distinguishes itself from. The demo vault and both capture suites all call theirs `Quarterly report.md`, and each says in prose or in a docblock why the name is free. The `Alpha/report.html.md` UNIT fixtures are the deliberate exception: they are the shape the plugin has to READ, and one of them asserts precisely that such a sidecar still works.

## Deviations from the standard plugin architecture

The workspace convention is that all plugins share the same architecture; intentional deviations are documented here.

- **None yet.**

## What the real app actually does (measured 2026-09-02 against Obsidian 1.14.0)

Measured over CDP with three throwaway `evalInObsidian` probes, which were deleted afterwards. These findings replace the questions that used to stand here; do not re-open them without re-measuring.

- **Nested frontmatter links are indexed.** Obsidian emits `frontmatterLinks` entries with dotted keys — `file-bundles.files.0`, `.1`, `.2` — for a link nested two levels under the declaration key, in the wikilink form *and* the markdown form. **Markdown links in frontmatter are indexed natively as of 1.14.0**: `Frontmatter Markdown Links` is not required for the cache to see them, so the earlier note that the markdown form only works when that plugin is installed no longer holds.
- **The free rename bookkeeping is real, and hostile to this declaration format.** Obsidian rewrites the entry in its own shortest-path style and **strips the mandatory prefix**: renaming `A/assets/diagram.png` turned `[[./assets/diagram.png]]` into `[[diagram-renamed.png]]`, and `[./notes.pdf](./notes.pdf)` into `[notes-renamed.pdf](notes-renamed.pdf)`. Moving the *declaring* note from `A/` to `B/` does the same to every relative entry (`[[./assets/diagram.png]]` becomes `[[diagram.png]]`, still resolving to the file left behind in `A/assets/`), while leaving a rooted `[[/shared/logo.png]]` untouched — Obsidian rewrites a link only when the link text has to change.
  - **Consequence: this plugin owns a re-anchoring pass.** A declaration Obsidian has rewritten no longer carries the `./` or `/` the format requires, so left alone a bundle would silently dissolve after an ordinary drag in the File Explorer. Any member link that still resolves but has lost its prefix is rewritten back to the anchored form. Rejecting a bare path on input and healing one on rewrite are the same rule seen from two sides, not a softening of it.
- **`folders` entries are never touched, because they are paths and not links.** `./assets` survived both a rename of that folder and a move of the declaring note — after which it silently named a different, non-existent folder. Rewriting them off `vault.on('rename')` is this plugin's job, as designed.
- **Both prefixes resolve.** From `A/main.md`, `metadataCache.getFirstLinkpathDest` answered `A/assets/diagram.png` for `./assets/diagram.png` and `shared/logo.png` for `/shared/logo.png`. Member paths are still resolved by this plugin's own path math, which is deterministic and unit-testable with no `App`; the measurement only confirms that nothing else resolves them differently.
- **Delete is safe to react to post-hoc, and coexistence holds.** With `Advanced Rename and Delete Handler` installed and enabled beside it, both plugins load. `vault.on('delete')` fires with the main file already gone from the vault and every declared member still present, untouched by that plugin's own cleanup.
- **Consequence for both delete and move: the bundle index is the source of truth at operation time.** The declaration cannot be re-read after the fact — on delete the file is gone, and on move Obsidian has already rewritten it. Membership is captured from the index before mutating, never by parsing afterwards.

## Open questions the build has to answer

- **Relationship to `Advanced Markdown Export`.** Its `src/dependency-resolver.ts` walks *discovered* dependencies (links, embeds, canvas); this plugin acts on *declared* ones. Different sources of truth, so the graph layer does not share cleanly — worth a look, not a blocker.

## Naming and licensing decisions

- **Name: `File Bundles`**, id `file-bundles`, verified free against the registry on 2026-08-30. Deliberately outside the `sidecar` / `companion` namespace, which is crowded and confusable, and outside the author's `Advanced-*` family, which by convention means "improves an Obsidian built-in" — there is no built-in here.
- **No takeover of `obsidian-sidecars`.** The "if you're a plugin dev and would like to take over ownership" notice recorded in the original task was on `Alb-O/obsidian-sidecars`, which now 404s. The project lives at `awesym/obsidian-sidecars` under **GPL-3.0**, incompatible with this plugin's MIT licensing, with no such notice in its README. The hand-over angle is closed.

## Traps to clear before the first release

- The scaffold ships a real rule in `src/styles/main.scss` on purpose. A `styles.css` that builds to **0 bytes** makes `gh release create` fail with `HTTP 400: Bad Content-Length` *after* the tag has been pushed, rolling the whole release back. Keep at least one real rule in there.
- `scripts/version.ts` deliberately carries **no** template-release guard, and must stay that way. The sample-plugin-extended template disables its own release with a guard keyed to the presence of a root `.template` marker file, which the scaffold deletes. It used to be keyed to the template's plugin id instead, so the scaffold's global rename re-armed it against the new plugin and made every release throw — `alias-quick-switcher` and `advanced-markdown-export` both shipped with that defect before it was fixed.
- **The demo-vault asset is `file-bundles-demo-vault.zip`, unversioned**, and it unzips into one `file-bundles-demo-vault-<version>` folder. The version lives inside the archive, never in its name, as `@mnaoumov/obsidian-dev-toolkit` builds it; both READMEs name this form. Do not reintroduce the versioned asset name — no release produces it.
