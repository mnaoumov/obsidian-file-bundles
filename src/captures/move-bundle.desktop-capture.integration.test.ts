/**
 * @file
 *
 * Records the README's hero film: a note that declares a bundle is moved into another folder, and the
 * files it declares arrive there with it.
 *
 * It writes PNG frames and a manifest into `demo-films/move-bundle/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are
 * ignored by git; the GIF, the MP4 and the poster are committed.
 *
 * **The move happens while the bundle is LOCKED**, because locking is what makes a bundle travel as one,
 * and a locked bundle hides its dependents. So the film unlocks it after the move, which is the frame that
 * shows the declared files arrived. Without that frame the move shows one row changing folder and proves
 * nothing.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step
 * relocks the bundle, moves it back, and opens the note in a fresh tab, since a tab's lit back arrow alone
 * fails `encode-demo-films --loop=fail`.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by file to the
 * `capture-films:desktop` project in `scripts/vitest-config.ts`.
 */

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import { join } from 'node:path';
import process from 'node:process';
// Renamed on purpose: a module-scope `sleep` would shadow the Obsidian runtime global the closures call.
import { setTimeout as sleepInNode } from 'node:timers/promises';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  pollInObsidian,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

/**
 * A File Explorer row, reduced to the collapse toggle the staged tree has to be opened with.
 */
interface CollapsibleFileItem {
  readonly collapsed?: boolean;
  readonly setCollapsed?: (this: void, isCollapsed: boolean) => Promise<void>;
}

/**
 * The File Explorer view, reduced to its rows.
 */
interface FileExplorerView {
  readonly fileItems: Record<string, CollapsibleFileItem>;
}

const PLUGIN_ID = 'file-bundles';

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'move-bundle';

const WAIT_TIMEOUT_IN_MILLISECONDS = 60_000;
const TEST_TIMEOUT_IN_MILLISECONDS = 600_000;

/**
 * A render settle: a poll can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 1500;

/**
 * The explorer is the subject, and the bundle's rows sit two levels deep.
 */
const EXPLORER_WIDTH_IN_PIXELS = 380;

const TRIPS_FOLDER = 'Trips';
const ARCHIVE_FOLDER = 'Archive';
const NOTE_NAME = 'Kyoto trip.md';
const ASSETS_FOLDER_NAME = 'Kyoto assets';

/**
 * What the File Explorer calls the assets folder's files: it strips the extension of every type it knows.
 */
const ROUTE_ROW_NAME = 'Route';

const NOTE_CONTENT = '---\n'
  + 'file-bundles:\n'
  + '  files:\n'
  + `    - "[[./${ASSETS_FOLDER_NAME}/Route.svg]]"\n`
  + '  folders:\n'
  + `    - ./${ASSETS_FOLDER_NAME}\n`
  + '---\n'
  + '\n'
  + '# Kyoto trip\n'
  + '\n'
  + 'This note declares a bundle: the route drawing and the assets folder belong with it.\n'
  + '\n'
  + 'Moving, renaming or deleting the note carries them along.\n';

/**
 * A placeholder drawing, in shapes rather than text so it renders the same on any host.
 *
 * @param fill - The accent color, so the files are visibly different.
 * @returns The SVG source.
 */
function buildDrawing(fill: string): string {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160">\n'
    + '  <rect width="240" height="160" rx="8" fill="#f4f5f8"/>\n'
    + `  <rect x="16" y="16" width="208" height="14" rx="7" fill="${fill}"/>\n`
    + '  <rect x="16" y="48" width="160" height="10" rx="5" fill="#d8dce5"/>\n'
    + '</svg>\n';
}

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [`${ARCHIVE_FOLDER}/2025 trips.md`]: '# 2025 trips\n',
    [`${TRIPS_FOLDER}/${ASSETS_FOLDER_NAME}/Map.svg`]: buildDrawing('#4f8a5b'),
    [`${TRIPS_FOLDER}/${ASSETS_FOLDER_NAME}/Route.svg`]: buildDrawing('#5a76b4'),
    [`${TRIPS_FOLDER}/${NOTE_NAME}`]: NOTE_CONTENT,
    'Reading list.md': '# Reading list\n\nWhat to read on the train.\n'
  });
  await vault.syncToDevice();

  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await pollInObsidian({
    input: { explorerWidthInPixels: EXPLORER_WIDTH_IN_PIXELS, notePath: notePath(TRIPS_FOLDER) },
    poll({ app, notePath: path }): boolean {
      const file = app.vault.getFileByPath(path);
      return Boolean(file && app.metadataCache.getFileCache(file)?.frontmatter);
    },
    async start({ app, explorerWidthInPixels, lib: { useVaultConfig } }): Promise<void> {
      // The declaration is a nested object, which the properties panel prints as raw JSON in red.
      // The capture vault is thrown away after the run, so the override is never restored.
      await useVaultConfig({ values: { propertiesInDocument: 'hidden', showInlineTitle: false } });
      app.updateInlineTitleDisplay();

      // The vault switcher would show the harness's generated `temp-vault-XXXXXX` name.
      const style = createEl('style');
      style.textContent = '.workspace-drawer-vault-switcher, .workspace-drawer-header-switcher, .workspace-sidedock-vault-profile { visibility: hidden; }';
      document.head.append(style);

      app.workspace.updateOptions();

      const { leftSplit, rightSplit } = app.workspace;
      rightSplit.collapse();
      leftSplit.expand();
      if ('setSize' in leftSplit) {
        leftSplit.setSize(explorerWidthInPixels);
      }
      const fileExplorerLeaf = app.workspace.getLeavesOfType('file-explorer')[0];
      if (fileExplorerLeaf) {
        await app.workspace.revealLeaf(fileExplorerLeaf);
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the declaration never reached the metadata cache',
    until: (isCached: boolean): boolean => isCached,
    vaultPath: vaultPath()
  });

  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}, TEST_TIMEOUT_IN_MILLISECONDS);

describe('desktop demo film', () => {
  it('move-bundle - a locked bundle moves as one', async () => {
    await openNoteInFreshTab(notePath(TRIPS_FOLDER));
    await waitForExplorer((names) => names.includes('Kyoto trip') && !names.includes(ROUTE_ROW_NAME));

    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    await film.shot(await shoot(), { caption: 'A note declares its files: one locked bundle', hold: 2 });

    await moveNote(TRIPS_FOLDER, ARCHIVE_FOLDER);
    await waitForExplorer((names) => !names.includes(ROUTE_ROW_NAME));
    await film.shot(await shoot(), { caption: 'Move the note into Archive', hold: 1.5 });

    await runToggleLockCommand();
    const unlockedNames = await waitForExplorer((names) => names.includes(ROUTE_ROW_NAME));
    expect(unlockedNames).toContain(ASSETS_FOLDER_NAME);
    expect(await readVaultPaths()).toContain(`${ARCHIVE_FOLDER}/${ASSETS_FOLDER_NAME}/Route.svg`);
    await film.shot(await shoot(), { caption: 'Unlock it: its files came along', hold: 2.5 });

    await runToggleLockCommand();
    await waitForExplorer((names) => !names.includes(ROUTE_ROW_NAME));
    await moveNote(ARCHIVE_FOLDER, TRIPS_FOLDER);
    await openNoteInFreshTab(notePath(TRIPS_FOLDER));
    await waitForExplorer((names) => names.includes('Kyoto trip') && !names.includes(ROUTE_ROW_NAME));
    expect(await readVaultPaths()).toContain(`${TRIPS_FOLDER}/${ASSETS_FOLDER_NAME}/Route.svg`);
    await film.shot(await shoot(), { caption: 'A note declares its files: one locked bundle', hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(4);
  }, TEST_TIMEOUT_IN_MILLISECONDS);
});

/**
 * Expands every folder of the File Explorer.
 *
 * A folder the tree has not expanded is a folder whose rows do not exist, which reads exactly like a
 * bundle hiding them. Expanded on every reading, because a move can create a folder and it arrives
 * collapsed.
 */
async function expandExplorer(): Promise<void> {
  await evalInObsidian({
    async callback({ app }) {
      const fileExplorerView = app.workspace.getLeavesOfType('file-explorer')[0]?.view as FileExplorerView | undefined;
      for (const item of Object.values(fileExplorerView?.fileItems ?? {})) {
        if (item.collapsed === true) {
          await item.setCollapsed?.(false);
        }
      }
    },
    vaultPath: vaultPath()
  });
}

/**
 * Moves the note between folders, the way dragging it in the File Explorer does, and waits until its
 * declared folder has arrived too.
 *
 * `fileManager.renameFile` is the sink Obsidian's own drag calls and the one the plugin listens to.
 *
 * @param fromFolder - The folder the note is in.
 * @param toFolder - The folder to move it into.
 */
async function moveNote(fromFolder: string, toFolder: string): Promise<void> {
  await pollInObsidian({
    input: {
      movedRoutePath: `${toFolder}/${ASSETS_FOLDER_NAME}/Route.svg`,
      sourcePath: notePath(fromFolder),
      targetPath: notePath(toFolder)
    },
    poll({ app, movedRoutePath }): boolean {
      return Boolean(app.vault.getFileByPath(movedRoutePath));
    },
    async start({ app, sourcePath, targetPath }): Promise<void> {
      const file = app.vault.getFileByPath(sourcePath);
      if (!file) {
        throw new Error(`The note is missing: ${sourcePath}`);
      }

      await app.fileManager.renameFile(file, targetPath);
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the declared files never followed the note into ${toFolder}`,
    until: (hasArrived: boolean): boolean => hasArrived,
    vaultPath: vaultPath()
  });

  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}

function notePath(folder: string): string {
  return `${folder}/${NOTE_NAME}`;
}

/**
 * Opens the note in a fresh tab in reading view and closes every other tab, so no tab carries a history
 * whose lit back arrow would differ between the first and the last frame.
 *
 * @param path - Vault-relative path of the note.
 */
async function openNoteInFreshTab(path: string): Promise<void> {
  await pollInObsidian({
    input: { path },
    poll({ app, path: expectedPath }): boolean {
      return app.workspace.getActiveFile()?.path === expectedPath && Boolean(document.querySelector('.markdown-preview-view'));
    },
    async start({ app, path: filePath }): Promise<void> {
      const file = app.vault.getFileByPath(filePath);
      if (!file) {
        throw new Error(`The note is missing: ${filePath}`);
      }

      const previousLeaves = [...app.workspace.getLeavesOfType('markdown'), ...app.workspace.getLeavesOfType('empty')].map((previousLeaf) => ({
        detach: (): void => {
          previousLeaf.detach();
        },
        leaf: previousLeaf
      }));
      const leaf = app.workspace.getLeaf('tab');
      await leaf.openFile(file, { active: true, state: { mode: 'preview' } });
      for (const previousLeaf of previousLeaves) {
        if (previousLeaf.leaf !== leaf) {
          previousLeaf.detach();
        }
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the note never opened: ${path}`,
    until: (isOpen: boolean): boolean => isOpen,
    vaultPath: vaultPath()
  });

  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}

/**
 * Reads the names the File Explorer paints. Hidden dependents stay in the DOM with `display: none`, so
 * only rows with a size count.
 *
 * @returns The painted names.
 */
async function readExplorerNames(): Promise<string[]> {
  return await evalInObsidian({
    callback() {
      return [...document.querySelectorAll('.nav-files-container .nav-file-title-content, .nav-files-container .nav-folder-title-content')]
        .filter((entry) => entry.getBoundingClientRect().width > 0)
        .map((entry) => entry.textContent);
    },
    vaultPath: vaultPath()
  });
}

async function readVaultPaths(): Promise<string[]> {
  return await evalInObsidian({
    callback({ app }) {
      return app.vault.getFiles().map((file) => file.path);
    },
    vaultPath: vaultPath()
  });
}

/**
 * Runs the plugin's toggle-lock command against the active file.
 */
async function runToggleLockCommand(): Promise<void> {
  await evalInObsidian({
    callback({ app, pluginId }) {
      if (!app.commands.executeCommandById(`${pluginId}:toggle-lock`)) {
        throw new Error('The toggle-lock command did not run.');
      }
    },
    input: { pluginId: PLUGIN_ID },
    vaultPath: vaultPath()
  });
}

async function shoot(): Promise<Uint8Array> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

function vaultPath(): string {
  return getTemporaryVault().path;
}

/**
 * Expands the explorer and reads it until the predicate accepts what it paints, then lets it settle.
 *
 * @param isExpected - Whether a reading is the one being waited for.
 * @returns The accepted names.
 */
async function waitForExplorer(isExpected: (names: string[]) => boolean): Promise<string[]> {
  const deadline = Date.now() + WAIT_TIMEOUT_IN_MILLISECONDS;
  let names: string[] = [];
  while (Date.now() < deadline) {
    await expandExplorer();
    await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
    names = await readExplorerNames();
    if (isExpected(names)) {
      return names;
    }
  }

  throw new Error(`The File Explorer never reached the expected state; it shows: ${names.join(' | ')}`);
}
