import type { CommandRegistrar } from '@mnaoumov/obsidian-lib/command-registrar';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { MenuEventRegistrar } from '@mnaoumov/obsidian-lib/menu-event-registrar';
import type {
  App,
  Menu,
  TAbstractFile
} from 'obsidian';

import { ComponentEx } from '@mnaoumov/obsidian-lib/components/component-ex';
import { isMarkdownFile } from '@mnaoumov/obsidian-lib/file-system';
import {
  getAvailablePath,
  trashSafe
} from '@mnaoumov/obsidian-lib/vault';
import { invokeAsyncSafely } from '@mnaoumov/typescript-lib/async';

import type { PluginSettingsComponent } from '../plugin-settings-component.ts';
import type { BundleDeclaration } from './bundle-declaration.ts';
import type { BundleIndexComponent } from './bundle-index-component.ts';

import {
  applyBundleCopies,
  createBundleSidecar,
  planBundleDuplication,
  rewriteBundleDeclaration,
  toDuplicatedDeclaration
} from './bundle-operations.ts';

/**
 * Parameters for the {@link FileBundlesComponent} constructor.
 */
export interface FileBundlesComponentConstructorParams {
  /**
   * The Obsidian application instance.
   */
  readonly app: App;

  /**
   * The index, which answers what belongs to what.
   */
  readonly bundleIndexComponent: BundleIndexComponent;

  /**
   * The command registrar.
   */
  readonly commandRegistrar: CommandRegistrar;

  /**
   * The menu registrar, for the File Explorer's context menu.
   */
  readonly menuEventRegistrar: MenuEventRegistrar;

  /**
   * The notice component.
   */
  readonly pluginNoticeComponent: PluginNoticeComponent;

  /**
   * The live plugin settings, which hold the unlocked bundles.
   */
  readonly pluginSettingsComponent: PluginSettingsComponent;
}

/**
 * Owns the plugin's entry points: its commands and its File Explorer menu items.
 *
 * Commands and a menu are deliberately the whole interaction surface. This plugin never registers a
 * rename/delete handler of its own — `Advanced Rename and Delete Handler` is the single owner of that
 * behavior in a vault and refuses to load beside a plugin that competes with it. `File Bundles` moves only
 * the dependents a bundle declares, and leaves links and attachments to that plugin.
 */
export class FileBundlesComponent extends ComponentEx {
  private readonly app: App;
  private readonly bundleIndexComponent: BundleIndexComponent;
  private readonly commandRegistrar: CommandRegistrar;
  private readonly menuEventRegistrar: MenuEventRegistrar;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;

  /**
   * Creates the component.
   *
   * @param params - The parameters.
   */
  public constructor(params: FileBundlesComponentConstructorParams) {
    super();
    this.app = params.app;
    this.bundleIndexComponent = params.bundleIndexComponent;
    this.commandRegistrar = params.commandRegistrar;
    this.menuEventRegistrar = params.menuEventRegistrar;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
  }

  /**
   * Registers the commands and the menu items.
   */
  public override onload(): void {
    super.onload();

    this.commandRegistrar.addCommand({
      callback: this.showBundleOfActiveFile.bind(this),
      id: 'show-bundle',
      name: 'Show the bundle the active file belongs to'
    });

    this.commandRegistrar.addCommand({
      callback: () => {
        invokeAsyncSafely(() => this.toggleLockOfActiveFile());
      },
      id: 'toggle-lock',
      name: 'Lock or unlock the bundle the active file belongs to'
    });

    this.commandRegistrar.addCommand({
      callback: () => {
        invokeAsyncSafely(() => this.deleteBundleOfActiveFile());
      },
      id: 'delete-bundle',
      name: 'Delete the bundle the active file belongs to'
    });

    this.commandRegistrar.addCommand({
      callback: () => {
        invokeAsyncSafely(() => this.duplicateBundleOfActiveFile());
      },
      id: 'duplicate-bundle',
      name: 'Duplicate the bundle the active file belongs to'
    });

    this.commandRegistrar.addCommand({
      callback: () => {
        invokeAsyncSafely(() => this.createSidecarOfActiveFile());
      },
      id: 'create-sidecar',
      name: 'Create a bundle sidecar note for the active file'
    });

    this.registerDisposable(this.menuEventRegistrar.registerFileMenuEventHandler((menu, abstractFile) => {
      this.addMenuItems(menu, abstractFile);
    }));
  }

  private addMenuItems(menu: Menu, abstractFile: TAbstractFile): void {
    const declaration = this.findBundleOf(abstractFile.path);
    if (!declaration) {
      if (this.canCreateSidecarFor(abstractFile.path)) {
        menu.addItem((item) => {
          item
            .setIcon('file-plus')
            .setTitle('Create bundle sidecar')
            .onClick(() => {
              invokeAsyncSafely(() => this.createSidecar(abstractFile.path));
            });
        });
      }
      return;
    }

    menu.addItem((item) => {
      item
        .setIcon(this.isUnlocked(declaration) ? 'lock' : 'unlock')
        .setTitle(this.isUnlocked(declaration) ? 'Lock bundle' : 'Unlock bundle')
        .onClick(() => {
          invokeAsyncSafely(() => this.toggleLock(declaration));
        });
    });

    menu.addItem((item) => {
      item
        .setIcon('trash')
        .setTitle('Delete bundle')
        .onClick(() => {
          invokeAsyncSafely(() => this.deleteBundle(declaration));
        });
    });
  }

  /**
   * Whether a path names a file that a sidecar note could declare a NEW bundle around: an existing file, not
   * a folder, not a note, and not already a bundle's own file or member.
   *
   * A note is refused because it declares its bundle in its own frontmatter, and a file some bundle already
   * claims is refused because a second declaration would make it a shared dependent by accident.
   */
  private canCreateSidecarFor(path: string): boolean {
    return this.app.vault.getFileByPath(path) !== null && !isMarkdownFile(path) && this.findBundleOf(path) === null;
  }

  private async createSidecar(mainPath: string): Promise<void> {
    const sidecar = await createBundleSidecar({
      app: this.app,
      frontmatterKey: this.pluginSettingsComponent.settings.frontmatterKey,
      mainPath
    });

    // Opened at once, because the note exists to be filled in: its `files` and `folders` are the user's to add.
    await this.app.workspace.getLeaf(false).openFile(sidecar);
    this.pluginNoticeComponent.showNotice(`created ${sidecar.path} declaring the bundle of ${mainPath}`);
  }

  private async createSidecarOfActiveFile(): Promise<void> {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) {
      this.pluginNoticeComponent.showNotice('no active file');
      return;
    }

    if (isMarkdownFile(activeFile)) {
      this.pluginNoticeComponent.showNotice(
        `${activeFile.path} is a note, which declares its bundle in its own frontmatter`
      );
      return;
    }

    const declaration = this.findBundleOf(activeFile.path);
    if (declaration) {
      this.pluginNoticeComponent.showNotice(
        `${activeFile.path} already belongs to the bundle of ${declaration.mainPath}`
      );
      return;
    }

    await this.createSidecar(activeFile.path);
  }

  /**
   * Deletes the bundle by trashing its MAIN file and letting the ordinary deletion path carry the rest.
   *
   * Deliberately not a second implementation of the propagation: the vault's `delete` is what the
   * operations component already listens for, so a bundle deleted from this command and one deleted by any
   * other means take exactly the same route.
   *
   * Obsidian does not throw when the system trash refuses the file: it shows its own notice and leaves the
   * file in place. So the deletion is announced only when the main file is really gone.
   */
  private async deleteBundle(declaration: BundleDeclaration): Promise<void> {
    if (!await trashSafe(this.app, declaration.mainPath)) {
      return;
    }

    this.pluginNoticeComponent.showNotice(`deleted the bundle of ${declaration.mainPath}`);
  }

  private async deleteBundleOfActiveFile(): Promise<void> {
    const declaration = this.findBundleOfActiveFile();
    if (!declaration) {
      return;
    }

    await this.deleteBundle(declaration);
  }

  /**
   * Duplicates the bundle: the main file, the note declaring it, and a copy of every dependent anchored to
   * the main file, written as ONE transaction.
   *
   * Nothing else in this plugin reacts to a duplication, because Obsidian raises no event for one — so
   * unlike move, rename and delete, this is the plugin's own operation rather than a propagation of the
   * vault's. That is also why it does not consult the unlocked list: unlocking says "do not move my files
   * when I move the main one", and here nothing happens to the original at all.
   */
  private async duplicateBundle(declaration: BundleDeclaration): Promise<void> {
    const copies = planBundleDuplication({
      declaration,
      newMainPath: getAvailablePath(this.app, declaration.mainPath)
    });

    const duplicatedDeclaration = toDuplicatedDeclaration({
      copies: await applyBundleCopies({ app: this.app, copies }),
      declaration
    });

    /*
     * The copy carries a verbatim copy of the original's declaration, which names the original's members.
     * Rewriting it is what makes the duplicate a bundle of its own rather than a second claimant on the
     * files it was copied from.
     */
    await rewriteBundleDeclaration({
      app: this.app,
      declaration: duplicatedDeclaration,
      frontmatterKey: this.pluginSettingsComponent.settings.frontmatterKey
    });

    this.pluginNoticeComponent.showNotice(
      `duplicated the bundle of ${declaration.mainPath} as ${duplicatedDeclaration.mainPath}`
    );
  }

  private async duplicateBundleOfActiveFile(): Promise<void> {
    const declaration = this.findBundleOfActiveFile();
    if (!declaration) {
      return;
    }

    await this.duplicateBundle(declaration);
  }

  private findBundleOf(path: string): BundleDeclaration | null {
    const index = this.bundleIndexComponent.getIndex();
    return index.getDeclarationsOfOwnPath(path)[0] ?? index.getDeclarationsOfMember(path)[0] ?? null;
  }

  private findBundleOfActiveFile(): BundleDeclaration | null {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) {
      this.pluginNoticeComponent.showNotice('no active file');
      return null;
    }

    const declaration = this.findBundleOf(activeFile.path);
    if (!declaration) {
      this.pluginNoticeComponent.showNotice(`no bundle declared for ${activeFile.path}`);
      return null;
    }

    return declaration;
  }

  private isUnlocked(declaration: BundleDeclaration): boolean {
    return this.pluginSettingsComponent.settings.unlockedBundleMainPaths.includes(declaration.mainPath);
  }

  private showBundleOfActiveFile(): void {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) {
      this.pluginNoticeComponent.showNotice('no active file');
      return;
    }

    const index = this.bundleIndexComponent.getIndex();

    const ownDeclarations = index.getDeclarationsOfMain(activeFile.path);
    if (ownDeclarations.length > 0) {
      const memberPaths = [
        ...new Set(ownDeclarations.flatMap((declaration) => declaration.members.map((member) => member.path)))
      ];
      const description = memberPaths.length === 0 ? 'a bundle with no dependents' : memberPaths.join(', ');
      this.pluginNoticeComponent.showNotice(`${activeFile.path} carries ${description}`);
      return;
    }

    /*
     * A sidecar note, which is the one file of a binary-main bundle the user can open in Obsidian. It is not
     * the main file, so it gets its own wording: saying it "carries" the dependents would present it as one.
     */
    const ownDeclaration = index.getDeclaration(activeFile.path);
    if (ownDeclaration) {
      this.pluginNoticeComponent.showNotice(
        `${activeFile.path} declares the bundle of ${ownDeclaration.mainPath}`
      );
      return;
    }

    const claimingDeclarations = index.getDeclarationsOfMember(activeFile.path);
    if (claimingDeclarations.length > 0) {
      const mainPaths = claimingDeclarations.map((declaration) => declaration.mainPath).join(', ');
      this.pluginNoticeComponent.showNotice(`${activeFile.path} travels with ${mainPaths}`);
      return;
    }

    this.pluginNoticeComponent.showNotice(`no bundle declared for ${activeFile.path}`);
  }

  /**
   * Flips a bundle between locked and unlocked.
   *
   * The state is the plugin's own, never a change to the note: unlocking reveals the dependents and stops
   * operations propagating, and locking again restores both, with the declaration untouched throughout.
   */
  private async toggleLock(declaration: BundleDeclaration): Promise<void> {
    const wasUnlocked = this.isUnlocked(declaration);

    await this.pluginSettingsComponent.editAndSave((settings) => {
      settings.unlockedBundleMainPaths = wasUnlocked
        ? settings.unlockedBundleMainPaths.filter((path) => path !== declaration.mainPath)
        : [...settings.unlockedBundleMainPaths, declaration.mainPath];
    });

    this.pluginNoticeComponent.showNotice(
      `${wasUnlocked ? 'locked' : 'unlocked'} the bundle of ${declaration.mainPath}`
    );
  }

  private async toggleLockOfActiveFile(): Promise<void> {
    const declaration = this.findBundleOfActiveFile();
    if (!declaration) {
      return;
    }

    await this.toggleLock(declaration);
  }
}
