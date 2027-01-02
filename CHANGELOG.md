# CHANGELOG

## 3.4.1

This release has 1 fix and 1 documentation change. 7 maintenance commits (tests, build, CI, refactoring, dependencies) are not listed.

### Fixed

- **delete:** do not announce a deletion the system trash refused

### Documentation

- **changelog:** add the library changes of 3.4.0

## 3.4.0

This release has 1 new feature, 3 fixes, 2 improvements and 3 documentation changes. 6 maintenance commits (tests, build, CI, refactoring, dependencies) are not listed.

### New

- **commands:** add `Request a feature` and `Start a discussion`

### Fixed

- **settings:** never save the defaults over settings that could not be read
- **delete:** never lose a file that cannot be put back when deleting a bundle fails halfway
- **manifest:** give manifest.json the README's one-line description

### Improved

- **notices:** hide informative notices, the update notice included, by themselves after 10 seconds
- **notices:** close the update notice on any of its buttons, and fit them on one line

### Documentation

- add .env.example with every key of .env
- **demo-vault:** leave the start-note welcome out of the docs site
- **agents:** move the reusable-workflow pins with the toolkit devDependency

## 3.3.0

This release has 1 new feature and 1 documentation change. 4 maintenance commits (tests, build, CI, refactoring, dependencies) are not listed.

### New

- **settings:** link the update notice straight to the repository changelog

### Documentation

- **agents:** name `Advanced Export` by its new name

## 3.2.1

This release has 1 fix and 2 documentation changes. 4 maintenance commits (tests, build, CI, refactoring, dependencies) are not listed.

### Fixed

- **explorer:** stop redrawing every File Explorer row on each scroll and edit

### Documentation

- say properties, not frontmatter, in user-facing text
- **agents:** spell the explorer invariant with words the spellcheck knows

## 3.2.0

This release has 1 new feature, 1 fix and 5 documentation changes. 10 maintenance commits (tests, build, CI, refactoring, dependencies) are not listed.

### New

- create a bundle sidecar note for a non-markdown file from the File Explorer or a command

### Fixed

- **deps:** float @mnaoumov/typescript-dev-toolkit to ^11.1.2

### Documentation

- **readme:** move to the four-audience shape with the move-bundle film as hero
- build the documentation site from the demo vault
- describe the CI release and the Linux CI Obsidian download
- **readme:** add the missing comma to the Debugging section
- write command names as one code span

## 3.1.1

This release has 6 documentation changes. 7 maintenance commits (tests, build, CI, refactoring, dependencies) are not listed.

### Documentation

- say the Open demo vault command is desktop-only
- refresh the README See also section
- switch the README badge line to Obsidian downloads and minimum Obsidian version
- **changelog:** regroup the published release notes for readers
- make issue attachments optional and strongly encouraged
- link to the Obsidian resources page

## 3.1.0

This release has 1 new feature and 6 documentation changes. 10 maintenance commits (tests, build, CI, refactoring, dependencies) are not listed.

### New

- add a Report a bug command

### Documentation

- **readme:** point bug reports at the Report a bug command
- add issue-filing instructions for AI agents
- **readme:** combine related resources and plugin comparisons
- **readme:** cut the README to a landing page, reference lives in the demo vault
- **readme:** add a Similar plugins section from a prior-art search
- **agents:** record the 3.0.0 release and why it is a major

## 3.0.0

This release has 1 breaking change and 3 documentation changes. 1 maintenance commit (tests, build, CI, refactoring, dependencies) is not listed.

### Breaking changes

- **deps:** move to `obsidian-lib` 6 and `obsidian-dev-toolkit` 5

### Documentation

- shorten the debugging section
- **readme:** lead the Debugging section with `Advanced Debug Mode`
- **agents:** record the 2.0.0 release and why it is a major

## 2.0.0

Migration: excluded-path entries now match case-insensitively in every form. An unescaped `*`, `?` or `[` makes an entry a glob (`*.pdf`, `Archive/**/*.png`, `tmp*/`), so a plain path that contains one of those characters literally must escape it (`Notes \[old\]`). An entry shaped `/pattern/flags` is a regular expression whose flags are honored, and a folder-only glob (ending in `/`) excludes a declared folder as well as its contents.

- **BREAKING: excluded paths take globs and match case-insensitively.** The excluded-paths setting now accepts globs and regular expressions with flags, and every entry matches regardless of case.
- Notices no longer repeat the plugin name inside their text.
- The README names the community directory as the way to install the plugin.

## 1.0.0

First release.

- **Declare a bundle.** A note can declare the files that belong with it, and the bundle then moves, renames and deletes as one: rename the main file and its sidecars follow, and delete it and they go too.
- **Bundle-aware duplicate.** A new command duplicates a file together with its whole bundle.
- A sidecar note is recognized as part of the bundle it declares.
- A bundle whose main file sits at the vault root propagates like any other.
- A declaration entry that names the vault root, or climbs above it, is rejected.
- Documentation is a demo vault, shipped with the release and in `demo-vault/` in the repository.
