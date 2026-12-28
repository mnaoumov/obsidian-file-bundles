/**
 * @file
 *
 * Deleting a bundle takes its own dependents and spares the ones another bundle also declares.
 *
 * The waiting happens in NODE, and that is not a style choice. One `evalInObsidian` closure is capped at
 * ~30s by the transport, so a closure that both acts and waits can spend the cap on a slow emulator. Each
 * wait is a `pollInObsidian` whose `poll` reads the vault and returns at once, and each settle is a
 * Node-side `sleepInNode`.
 */

// Imported under a different name on purpose: a module-scope `sleep` shadows the Obsidian runtime global
// that a serialized closure would otherwise reach for, and the failure is an opaque `ReferenceError` from
// inside the closure rather than anything naming this import.
import dedent from 'dedent';
import { setTimeout as sleepInNode } from 'node:timers/promises';
import {
  evalInObsidian,
  pollInObsidian
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  describe,
  expect,
  it
} from 'vitest';

const ALPHA_CONTENT = dedent`
  ---
  file-bundles:
    files:
      - "[[./assets/diagram.png]]"
      - "[[/DeleteTestShared/logo.png]]"
  ---

  Alpha.\n
`;

const BETA_CONTENT = dedent`
  ---
  file-bundles:
    files:
      - "[[/DeleteTestShared/logo.png]]"
  ---

  Beta.\n
`;

const SETTLE_DELAY_IN_MS = 2000;
const TEST_TIMEOUT_IN_MS = 120_000;

/*
 * A NODE-side budget, so the transport's per-eval cap does not bound it: what it covers is a series of
 * short polls rather than one long closure. Generous on purpose — the emulator is the slow end, and what
 * is waited on here lands in well under a second on a desktop.
 */
const WAIT_TIMEOUT_IN_MS = 30_000;

describe('Deleting a bundle', () => {
  it('should take its own dependents and spare the one another bundle also declares', { timeout: TEST_TIMEOUT_IN_MS }, async () => {
    const vaultPath = getTemporaryVault().path;

    await pollInObsidian({
      input: {
        ALPHA_CONTENT,
        BETA_CONTENT
      },
      poll({ app }): boolean {
        return ['DeleteTest/alpha.md', 'DeleteTestOther/beta.md'].every((path) => {
          const file = app.vault.getFileByPath(path);
          return !!file && !!app.metadataCache.getFileCache(file)?.frontmatter;
        });
      },
      async start({ ALPHA_CONTENT: alphaContent, app, BETA_CONTENT: betaContent }): Promise<void> {
        async function ensureFolder(path: string): Promise<void> {
          try {
            await app.vault.createFolder(path);
          } catch {
            // Already there.
          }
        }

        async function create(path: string, content: string): Promise<void> {
          const slashIndex = path.lastIndexOf('/');
          if (slashIndex > 0) {
            await ensureFolder(path.slice(0, slashIndex));
          }
          try {
            await app.vault.create(path, content);
          } catch {
            // Already there.
          }
        }

        await create('DeleteTestShared/logo.png', 'logo');
        await create('DeleteTest/assets/diagram.png', 'diagram');
        await create('DeleteTest/alpha.md', alphaContent);
        await create('DeleteTestOther/beta.md', betaContent);
      },
      timeoutInMilliseconds: WAIT_TIMEOUT_IN_MS,
      timeoutMessage: 'both declarations never reached the metadata cache',
      until: (areBothParsed: boolean): boolean => areBothParsed,
      vaultPath
    });

    await sleepInNode(SETTLE_DELAY_IN_MS);

    await pollInObsidian({
      async poll({ app }): Promise<boolean> {
        return !await app.vault.adapter.exists('DeleteTest/assets/diagram.png');
      },
      async start({ app }): Promise<void> {
        const mainFile = app.vault.getAbstractFileByPath('DeleteTest/alpha.md');
        if (!mainFile) {
          throw new Error('The staged main file is missing: DeleteTest/alpha.md');
        }

        await app.fileManager.trashFile(mainFile);
      },
      timeoutInMilliseconds: WAIT_TIMEOUT_IN_MS,
      timeoutMessage: 'the dependent never went with its main file',
      until: (isDependentGone: boolean): boolean => isDependentGone,
      vaultPath
    });

    // The shared dependent staying is a negative nothing can wait for, so a wrong deletion gets time to land.
    await sleepInNode(SETTLE_DELAY_IN_MS);

    const result = await evalInObsidian({
      async callback({ app }) {
        return {
          hasOwnDependent: await app.vault.adapter.exists('DeleteTest/assets/diagram.png'),
          hasSharedDependent: await app.vault.adapter.exists('DeleteTestShared/logo.png')
        };
      },
      vaultPath
    });

    expect(result.hasOwnDependent).toBe(false);

    /*
     * The invariant the whole delete path exists to hold: a file two bundles declare outlives the deletion
     * of either one of them.
     */
    expect(result.hasSharedDependent).toBe(true);
  });
});
