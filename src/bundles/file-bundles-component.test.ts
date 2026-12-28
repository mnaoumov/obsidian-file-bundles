import type { CommandRegistrar } from '@mnaoumov/obsidian-lib/command-registrar';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  FileMenuEventHandler,
  MenuEventRegistrar
} from '@mnaoumov/obsidian-lib/menu-event-registrar';
import type {
  Command,
  Menu,
  MenuItem,
  TAbstractFile
} from 'obsidian';

import { sleep } from '@mnaoumov/typescript-lib/async';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  App,
  FileView,
  WorkspaceLeaf
} from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettingsComponent } from '../plugin-settings-component.ts';
import type { BundleDeclaration } from './bundle-declaration.ts';
import type { BundleIndexComponent } from './bundle-index-component.ts';

import { PluginSettings } from '../plugin-settings.ts';
import {
  BundleMemberAnchoring,
  BundleMemberKind
} from './bundle-declaration.ts';
import { BundleIndex } from './bundle-index.ts';
import { FileBundlesComponent } from './file-bundles-component.ts';

const IMAGE_EXTENSIONS = ['jpg', 'png'];
const IMAGE_VIEW_TYPE = 'image';
const SETTLE_DELAY_IN_MS = 20;

interface MenuItemStub {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The menu recorder updates this field when setIcon is called.
  icon: string;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The menu recorder updates this field when onClick is called.
  onClick: (this: void) => void;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The menu recorder updates this field when setTitle is called.
  title: string;
}

/*
 * Obsidian registers an image view for these extensions up front; the mock registers only the Markdown view, so a
 * `.png` would otherwise open into an empty leaf and `getActiveFile()` would answer `null`.
 */
class ImageView extends FileView {
  public override canAcceptExtension(extension: string): boolean {
    return IMAGE_EXTENSIONS.includes(extension);
  }

  public override getViewType(): string {
    return IMAGE_VIEW_TYPE;
  }
}

describe('FileBundlesComponent', () => {
  let app: App;
  let commands: Command[];
  let fileMenuHandlers: FileMenuEventHandler[];
  let index: BundleIndex;
  let settings: PluginSettings;
  let showNoticeMock: PluginNoticeComponent['showNotice'];

  beforeEach(() => {
    vi.clearAllMocks();
    app = App.createConfigured__();
    app.viewRegistry.registerViewWithExtensions(
      IMAGE_EXTENSIONS,
      IMAGE_VIEW_TYPE,
      (leaf) => new ImageView(WorkspaceLeaf.fromOriginalType3__(leaf)).asOriginalType4__()
    );
    commands = [];
    fileMenuHandlers = [];
    index = new BundleIndex();
    settings = new PluginSettings();
    showNoticeMock = vi.fn<PluginNoticeComponent['showNotice']>();
  });

  function createComponent(): FileBundlesComponent {
    const component = new FileBundlesComponent({
      app: app.asOriginalType__(),
      bundleIndexComponent: strictProxy<BundleIndexComponent>({
        getIndex: () => index
      }),
      commandRegistrar: strictProxy<CommandRegistrar>({
        addCommand: (command: Command) => {
          commands.push(command);
        }
      }),
      menuEventRegistrar: strictProxy<MenuEventRegistrar>({
        registerFileMenuEventHandler: (handler: FileMenuEventHandler) => {
          fileMenuHandlers.push(handler);
          return { dispose: (): void => undefined, [Symbol.dispose]: (): void => undefined };
        }
      }),
      pluginNoticeComponent: strictProxy<PluginNoticeComponent>({ showNotice: showNoticeMock }),
      pluginSettingsComponent: strictProxy<PluginSettingsComponent>({
        editAndSave: async (settingsEditor: (settings: PluginSettings) => void) => {
          settingsEditor(settings);
          await sleep({ milliseconds: SETTLE_DELAY_IN_MS });
        },
        settings
      })
    });
    component.load();
    return component;
  }

  function openFileMenu(path: string): MenuItemStub[] {
    const items: MenuItemStub[] = [];
    const menu = castTo<Menu>({
      addItem: (callback: (item: MenuItem) => void) => {
        const item: MenuItemStub = {
          icon: '',
          onClick: () => undefined,
          title: ''
        };
        const menuItem: MenuItem = castTo<MenuItem>({
          onClick: (handler: () => void) => {
            item.onClick = handler;
            return menuItem;
          },
          setIcon: (icon: string) => {
            item.icon = icon;
            return menuItem;
          },
          setTitle: (title: string) => {
            item.title = title;
            return menuItem;
          }
        });
        callback(menuItem);
        items.push(item);
        return menu;
      }
    });

    for (const handler of fileMenuHandlers) {
      handler(menu, castTo<TAbstractFile>({ path }), 'file-explorer-context-menu');
    }

    return items;
  }

  function declare(overrides: Partial<BundleDeclaration> & Pick<BundleDeclaration, 'declaringPath'>): void {
    index.setDeclaration({
      mainPath: overrides.declaringPath,
      members: [],
      ...overrides
    });
  }

  async function activate(path: string): Promise<void> {
    // `createSync__` rather than `TFile.create__`: the latter builds a `TFile` without registering it
    // in the vault's index, so the workspace could not open it.
    app.vault.createSync__(path, '');
    const file = app.vault.getFileByPath(path);
    const leaf = app.workspace.getLeaf(true);
    if (file) {
      await leaf.openFile(file);
    }
    app.workspace.setActiveLeaf(leaf);
  }

  function invokeCommand(id: string): void {
    commands.find((command) => command.id === id)?.callback?.();
  }

  /*
   * Commands and a menu are the whole surface. Registering a rename/delete handler here would make Advanced
   * Rename and Delete Handler refuse to load beside this plugin, so what is NOT registered is a correctness
   * property rather than tidiness.
   */
  it('should register its five commands and patch nothing', () => {
    createComponent();
    expect(commands.map((command) => command.id))
      .toEqual(['show-bundle', 'toggle-lock', 'delete-bundle', 'duplicate-bundle', 'create-sidecar']);
  });

  it('should say so when there is no active file', () => {
    createComponent();

    invokeCommand('show-bundle');
    expect(showNoticeMock).toHaveBeenCalledWith('no active file');
  });

  it('should say so when the active file belongs to no bundle', async () => {
    await activate('Alpha/alpha.jpg.md');
    createComponent();

    invokeCommand('show-bundle');
    expect(showNoticeMock).toHaveBeenCalledWith('no bundle declared for Alpha/alpha.jpg.md');
  });

  it('should list what travels with a main file', async () => {
    await activate('Alpha/alpha.md');
    declare({
      declaringPath: 'Alpha/alpha.md',
      members: [{
        anchoring: BundleMemberAnchoring.Relative,
        isAnchorPrefixMissing: false,
        isWikilink: true,
        kind: BundleMemberKind.File,
        path: 'Alpha/assets/diagram.png'
      }]
    });
    createComponent();

    invokeCommand('show-bundle');
    expect(showNoticeMock).toHaveBeenCalledWith('Alpha/alpha.md carries Alpha/assets/diagram.png');
  });

  it('should say a main file has no dependents rather than trailing off', async () => {
    await activate('Alpha/alpha.md');
    declare({ declaringPath: 'Alpha/alpha.md' });
    createComponent();

    invokeCommand('show-bundle');
    expect(showNoticeMock).toHaveBeenCalledWith('Alpha/alpha.md carries a bundle with no dependents');
  });

  it('should name the main file a dependent travels with', async () => {
    await activate('Alpha/assets/diagram.png');
    declare({
      declaringPath: 'Alpha/alpha.md',
      members: [{
        anchoring: BundleMemberAnchoring.Relative,
        isAnchorPrefixMissing: false,
        isWikilink: true,
        kind: BundleMemberKind.File,
        path: 'Alpha/assets/diagram.png'
      }]
    });
    createComponent();

    invokeCommand('show-bundle');
    expect(showNoticeMock).toHaveBeenCalledWith('Alpha/assets/diagram.png travels with Alpha/alpha.md');
  });

  it('should name every bundle a shared dependent travels with', async () => {
    await activate('Shared/logo.png');
    const member = {
      anchoring: BundleMemberAnchoring.Rooted,
      isAnchorPrefixMissing: false,
      isWikilink: true,
      kind: BundleMemberKind.File,
      path: 'Shared/logo.png'
    };
    declare({ declaringPath: 'Alpha/alpha.md', members: [member] });
    declare({ declaringPath: 'Beta/beta.md', members: [member] });
    createComponent();

    invokeCommand('show-bundle');
    expect(showNoticeMock).toHaveBeenCalledWith(
      'Shared/logo.png travels with Alpha/alpha.md, Beta/beta.md'
    );
  });

  it('should not report anything until the command is invoked', () => {
    createComponent();
    expect(showNoticeMock).not.toHaveBeenCalled();
  });

  describe('locking and unlocking', () => {
    beforeEach(async () => {
      await activate('Alpha/alpha.md');
      declare({ declaringPath: 'Alpha/alpha.md' });
    });

    /*
     * The state is the plugin's own. Unlocking never rewrites the note — the declaration still says the
     * files belong together, and locking again simply starts honouring it.
     */
    it('should unlock a locked bundle without touching the note', async () => {
      createComponent();

      invokeCommand('toggle-lock');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(settings.unlockedBundleMainPaths).toEqual(['Alpha/alpha.md']);
      expect(showNoticeMock).toHaveBeenCalledWith('unlocked the bundle of Alpha/alpha.md');
    });

    it('should lock an unlocked bundle again', async () => {
      settings.unlockedBundleMainPaths = ['Alpha/alpha.md'];
      createComponent();

      invokeCommand('toggle-lock');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(settings.unlockedBundleMainPaths).toEqual([]);
      expect(showNoticeMock).toHaveBeenCalledWith('locked the bundle of Alpha/alpha.md');
    });

    it('should say so when the active file belongs to no bundle', async () => {
      await activate('Alpha/unrelated.md');
      createComponent();

      invokeCommand('toggle-lock');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock).toHaveBeenCalledWith('no bundle declared for Alpha/unrelated.md');
      expect(settings.unlockedBundleMainPaths).toEqual([]);
    });

    it('should say so when there is no active file at all', async () => {
      createComponent();
      app.workspace.setActiveLeaf(app.workspace.getLeaf(true));

      invokeCommand('toggle-lock');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(settings.unlockedBundleMainPaths).toEqual([]);
    });
  });

  describe('deleting a bundle', () => {
    /*
     * Deleting the main file is the whole implementation on purpose: the vault's own `delete` is what the
     * operations component listens for, so a bundle deleted from here takes exactly the route a bundle
     * deleted any other way takes.
     */
    it('should trash the main file and leave the propagation to the ordinary path', async () => {
      await activate('Alpha/alpha.md');
      declare({ declaringPath: 'Alpha/alpha.md' });
      createComponent();

      invokeCommand('delete-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock).toHaveBeenCalledWith('deleted the bundle of Alpha/alpha.md');
    });

    it('should do nothing when the active file belongs to no bundle', async () => {
      await activate('Alpha/unrelated.md');
      createComponent();

      invokeCommand('delete-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock).toHaveBeenCalledWith('no bundle declared for Alpha/unrelated.md');
    });

    /*
     * Obsidian does not throw when the system trash refuses a file: `trashFile` resolves to `false`, shows its
     * own notice and leaves the file in place.
     */
    it('should not announce a deletion the system trash refused', async () => {
      declare({ declaringPath: 'Alpha/alpha.md' });
      await activate('Alpha/alpha.md');
      vi.spyOn(app.fileManager, 'trashFile').mockResolvedValue(false);
      createComponent();

      invokeCommand('delete-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(vi.mocked(app.fileManager.trashFile)).toHaveBeenCalledOnce();
      expect(app.vault.getFileByPath('Alpha/alpha.md')).not.toBeNull();
      expect(showNoticeMock).not.toHaveBeenCalled();
    });
  });

  describe('duplicating a bundle', () => {
    function readFile(path: string): string {
      const file = app.vault.getFileByPath(path);
      if (!file) {
        throw new Error(`The test vault has no ${path}`);
      }
      return app.vault.readSync__(file);
    }

    /*
     * Duplicating into the folder the bundle already sits in is the ordinary case, and it is the one where
     * every dependent's mirrored destination is its own path — so the copies landing beside the originals,
     * rather than nowhere, is the whole behavior.
     */
    it('should copy the main file and its dependents, leaving the originals', async () => {
      await activate('Alpha/alpha.md');
      app.vault.createFolderSync__('Alpha/assets');
      app.vault.createSync__('Alpha/assets/diagram.png', 'diagram');
      declare({
        declaringPath: 'Alpha/alpha.md',
        members: [{
          anchoring: BundleMemberAnchoring.Relative,
          isAnchorPrefixMissing: false,
          isWikilink: true,
          kind: BundleMemberKind.File,
          path: 'Alpha/assets/diagram.png'
        }]
      });
      createComponent();

      invokeCommand('duplicate-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(app.vault.getFileByPath('Alpha/alpha 1.md')).not.toBeNull();
      expect(readFile('Alpha/assets/diagram 1.png')).toBe('diagram');
      expect(app.vault.getFileByPath('Alpha/assets/diagram.png')).not.toBeNull();
      expect(showNoticeMock)
        .toHaveBeenCalledWith('duplicated the bundle of Alpha/alpha.md as Alpha/alpha 1.md');
    });

    /*
     * The copy arrives carrying a verbatim copy of the original's declaration, which names the original's
     * members. Rewriting it is what makes the duplicate a bundle of its own.
     */
    it('should rewrite the copy declaration to name its own members', async () => {
      await activate('Alpha/alpha.md');
      app.vault.createSync__('Alpha/diagram.png', 'diagram');
      declare({
        declaringPath: 'Alpha/alpha.md',
        members: [{
          anchoring: BundleMemberAnchoring.Relative,
          isAnchorPrefixMissing: false,
          isWikilink: true,
          kind: BundleMemberKind.File,
          path: 'Alpha/diagram.png'
        }]
      });
      createComponent();

      invokeCommand('duplicate-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(readFile('Alpha/alpha 1.md')).toContain('./diagram 1.png');
    });

    it('should do nothing when the active file belongs to no bundle', async () => {
      await activate('Alpha/unrelated.md');
      createComponent();

      invokeCommand('duplicate-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock).toHaveBeenCalledWith('no bundle declared for Alpha/unrelated.md');
      expect(app.vault.getFileByPath('Alpha/unrelated 1.md')).toBeNull();
    });
  });

  /*
   * The sidecar shape, and the one the user is most likely to be standing on: a binary main cannot be opened
   * in Obsidian at all, so the note declaring it is the only file of the pair a command can be invoked from.
   * Every command read the main-file map alone and answered "no bundle declared" for exactly that file.
   */
  describe('a bundle declared by a sidecar note', () => {
    const MAIN_PATH = 'Alpha/report.html';
    const SIDECAR_PATH = 'Alpha/report.html.md';

    beforeEach(async () => {
      app.vault.createSync__(MAIN_PATH, 'report');
      await activate(SIDECAR_PATH);
      declare({ declaringPath: SIDECAR_PATH, mainPath: MAIN_PATH });
    });

    /*
     * Not the "carries" wording the main file gets: the sidecar is a bundle's own file but is not its main,
     * and saying it carries the dependents would present it as one.
     */
    it('should name the main file the sidecar declares', () => {
      createComponent();

      invokeCommand('show-bundle');
      expect(showNoticeMock)
        .toHaveBeenCalledWith('Alpha/report.html.md declares the bundle of Alpha/report.html');
    });

    it('should lock and unlock the bundle from the sidecar', async () => {
      createComponent();

      invokeCommand('toggle-lock');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(settings.unlockedBundleMainPaths).toEqual([MAIN_PATH]);
      expect(showNoticeMock).toHaveBeenCalledWith('unlocked the bundle of Alpha/report.html');
    });

    it('should delete the bundle from the sidecar', async () => {
      createComponent();

      invokeCommand('delete-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock).toHaveBeenCalledWith('deleted the bundle of Alpha/report.html');
    });

    it('should duplicate the bundle from the sidecar', async () => {
      createComponent();

      invokeCommand('duplicate-bundle');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(app.vault.getFileByPath('Alpha/report 1.html')).not.toBeNull();
      expect(app.vault.getFileByPath('Alpha/report 1.html.md')).not.toBeNull();
      expect(showNoticeMock)
        .toHaveBeenCalledWith('duplicated the bundle of Alpha/report.html as Alpha/report 1.html');
    });

    it('should offer the menu items on the sidecar row', () => {
      createComponent();

      expect(openFileMenu(SIDECAR_PATH).map((item) => item.title)).toEqual(['Unlock bundle', 'Delete bundle']);
    });
  });

  describe('creating a bundle sidecar', () => {
    function readFile(path: string): string {
      const file = app.vault.getFileByPath(path);
      if (!file) {
        throw new Error(`The test vault has no ${path}`);
      }
      return app.vault.readSync__(file);
    }

    /*
     * Named `<base name> bundle.md`, never `alpha.jpg.md`: Obsidian strips `.md` from every row, so the
     * obvious name would paint two rows reading the same.
     */
    it('should create a sidecar declaring the active file and open it', async () => {
      await activate('Alpha/alpha.jpg');
      createComponent();

      invokeCommand('create-sidecar');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      const content = readFile('Alpha/alpha bundle.md');
      expect(content).toContain('file-bundles:');
      expect(content).toContain('main: "[[./alpha.jpg]]"');
      expect(app.workspace.getActiveFile()?.path).toBe('Alpha/alpha bundle.md');
      expect(showNoticeMock)
        .toHaveBeenCalledWith('created Alpha/alpha bundle.md declaring the bundle of Alpha/alpha.jpg');
    });

    it('should pick a free name when the default one is taken', async () => {
      app.vault.createSync__('Alpha/alpha bundle.md', 'taken');
      await activate('Alpha/alpha.jpg');
      createComponent();

      invokeCommand('create-sidecar');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(readFile('Alpha/alpha bundle.md')).toBe('taken');
      expect(readFile('Alpha/alpha bundle 1.md')).toContain('main: "[[./alpha.jpg]]"');
    });

    it('should refuse a note, which declares its bundle in its own frontmatter', async () => {
      await activate('Alpha/alpha.md');
      createComponent();

      invokeCommand('create-sidecar');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock)
        .toHaveBeenCalledWith('Alpha/alpha.md is a note, which declares its bundle in its own frontmatter');
      expect(app.vault.getFileByPath('Alpha/alpha bundle.md')).toBeNull();
    });

    it('should refuse a file that already belongs to a bundle', async () => {
      await activate('Alpha/assets/diagram.png');
      declare({
        declaringPath: 'Alpha/alpha.md',
        members: [{
          anchoring: BundleMemberAnchoring.Relative,
          isAnchorPrefixMissing: false,
          isWikilink: true,
          kind: BundleMemberKind.File,
          path: 'Alpha/assets/diagram.png'
        }]
      });
      createComponent();

      invokeCommand('create-sidecar');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock)
        .toHaveBeenCalledWith('Alpha/assets/diagram.png already belongs to the bundle of Alpha/alpha.md');
      expect(app.vault.getFileByPath('Alpha/assets/diagram bundle.md')).toBeNull();
    });

    it('should say so when there is no active file', async () => {
      createComponent();

      invokeCommand('create-sidecar');
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock).toHaveBeenCalledWith('no active file');
    });

    it('should offer the menu item on an undeclared non-markdown file, and create the sidecar from it', async () => {
      app.vault.createSync__('Alpha/report.pdf', 'report');
      createComponent();

      const items = openFileMenu('Alpha/report.pdf');
      expect(items.map((item) => item.title)).toEqual(['Create bundle sidecar']);
      expect(items[0]?.icon).toBe('file-plus');

      items[0]?.onClick();
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(readFile('Alpha/report bundle.md')).toContain('main: "[[./report.pdf]]"');
    });

    it('should not offer the menu item on a note or a folder', () => {
      app.vault.createSync__('Alpha/alpha.md', '');
      createComponent();

      expect(openFileMenu('Alpha/alpha.md')).toEqual([]);
      expect(openFileMenu('Alpha')).toEqual([]);
    });
  });

  describe('the File Explorer menu', () => {
    it('should offer unlocking and deleting on a bundle row', () => {
      declare({ declaringPath: 'Alpha/alpha.md' });
      createComponent();

      const items = openFileMenu('Alpha/alpha.md');

      expect(items.map((item) => item.title)).toEqual(['Unlock bundle', 'Delete bundle']);
      expect(items[0]?.icon).toBe('unlock');
    });

    it('should offer locking on an unlocked bundle', () => {
      declare({ declaringPath: 'Alpha/alpha.md' });
      settings.unlockedBundleMainPaths = ['Alpha/alpha.md'];
      createComponent();

      const items = openFileMenu('Alpha/alpha.md');

      expect(items[0]?.title).toBe('Lock bundle');
      expect(items[0]?.icon).toBe('lock');
    });

    it('should offer the same items on a dependent row', () => {
      declare({
        declaringPath: 'Alpha/alpha.md',
        members: [{
          anchoring: BundleMemberAnchoring.Relative,
          isAnchorPrefixMissing: false,
          isWikilink: true,
          kind: BundleMemberKind.File,
          path: 'Alpha/assets/diagram.png'
        }]
      });
      createComponent();

      expect(openFileMenu('Alpha/assets/diagram.png')).toHaveLength(2);
    });

    it('should add nothing to a file no bundle claims', () => {
      declare({ declaringPath: 'Alpha/alpha.md' });
      createComponent();

      expect(openFileMenu('Alpha/unrelated.md')).toEqual([]);
    });

    it('should unlock from the menu', async () => {
      declare({ declaringPath: 'Alpha/alpha.md' });
      createComponent();

      openFileMenu('Alpha/alpha.md')[0]?.onClick();
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(settings.unlockedBundleMainPaths).toEqual(['Alpha/alpha.md']);
    });

    it('should delete from the menu', async () => {
      app.vault.createSync__('Alpha/alpha.md', '');
      declare({ declaringPath: 'Alpha/alpha.md' });
      createComponent();

      openFileMenu('Alpha/alpha.md')[1]?.onClick();
      await sleep({ milliseconds: SETTLE_DELAY_IN_MS });

      expect(showNoticeMock).toHaveBeenCalledWith('deleted the bundle of Alpha/alpha.md');
    });
  });
});
