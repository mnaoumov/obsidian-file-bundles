import type { FileExplorerView } from '@obsidian-typings/obsidian-public-latest';
import type { App } from 'obsidian';

import { LayoutReadyComponent } from '@mnaoumov/obsidian-lib/components/layout-ready-component';
import { getLoadedViewOfType } from '@mnaoumov/obsidian-lib/view-of-type';

import type { PluginSettingsComponent } from '../plugin-settings-component.ts';
import type { BundleIndexComponent } from './bundle-index-component.ts';

import { BundleMemberKind } from './bundle-declaration.ts';

/**
 * Parameters for the {@link BundleExplorerComponent} constructor.
 */
export interface BundleExplorerComponentConstructorParams {
  /**
   * The Obsidian application instance.
   */
  readonly app: App;

  /**
   * The index, which answers which rows are main files and which are dependents.
   */
  readonly bundleIndexComponent: BundleIndexComponent;

  /**
   * The live plugin settings.
   */
  readonly pluginSettingsComponent: PluginSettingsComponent;
}

const DATA_PATH_ATTRIBUTE = 'data-path';
const DATA_PATH_SELECTOR = `[${DATA_PATH_ATTRIBUTE}]`;
const DEPENDENT_CSS_CLASS = 'file-bundles-dependent';
const FILE_EXPLORER_VIEW_TYPE = 'file-explorer';
const HIDDEN_CSS_CLASS = 'file-bundles-hidden';
const MAIN_CSS_CLASS = 'file-bundles-main';

/**
 * Shows a bundle in the File Explorer as one thing: the main file marked, its dependents folded away.
 *
 * Display ONLY. It adds and removes CSS classes on rows the File Explorer has already drawn, and touches
 * nothing else. `Advanced Exclude` hides a file by removing it from the vault index — correct for exclusion
 * and wrong here, because a bundle's dependents have to stay indexed and stay resolvable as link targets.
 * That is the entire difference between a locked bundle and an excluded folder, so this component
 * deliberately borrows that plugin's way of reaching the file tree and none of its index projection.
 *
 * It never walks every row of the File Explorer. Both of its triggers fire far too often for that: the
 * explorer attaches rows on every scrolled frame, and the index changes on every metadata change in the
 * vault. A pass over every row of a large vault took over 400 ms, once per frame and once per edit.
 */
export class BundleExplorerComponent extends LayoutReadyComponent {
  private readonly bundleIndexComponent: BundleIndexComponent;

  /**
   * The rows this component has put a class on, so a redraw can clear them without visiting every row.
   */
  private readonly classedPaths = new Set<string>();

  private observedContainer: HTMLElement | null = null;
  private observer: MutationObserver | null = null;
  private readonly pluginSettingsComponent: PluginSettingsComponent;

  /**
   * Creates the component.
   *
   * @param params - The parameters.
   */
  public constructor(params: BundleExplorerComponentConstructorParams) {
    super(params.app);
    this.bundleIndexComponent = params.bundleIndexComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
  }

  /**
   * Removes every class this component added, so unloading the plugin leaves the explorer as it found it.
   */
  public override onunload(): void {
    this.disconnectObserver();

    const fileItems = this.getFileExplorerView()?.fileItems ?? {};
    for (const path of this.classedPaths) {
      const treeItem = fileItems[path];
      if (!treeItem) {
        continue;
      }
      treeItem.el.removeClass(HIDDEN_CSS_CLASS);
      treeItem.selfEl.removeClass(MAIN_CSS_CLASS, DEPENDENT_CSS_CLASS);
    }
    this.classedPaths.clear();

    super.onunload();
  }

  /**
   * Draws the current state, and redraws it whenever the index or the explorer changes.
   */
  protected override onLayoutReady(): void {
    this.observeFileExplorer();
    this.apply();

    this.bundleIndexComponent.registerChangeHandler(() => {
      this.apply();
    });

    this.registerEvent(this.app.workspace.on('layout-change', () => {
      this.observeFileExplorer();
      this.apply();
    }));
  }

  /**
   * Redraws every row a bundle could be marking, plus every row marked before, and no other.
   */
  private apply(): void {
    const fileExplorerView = this.getFileExplorerView();
    if (!fileExplorerView) {
      return;
    }

    const candidatePaths = new Set(this.classedPaths);
    const folderPrefixes: string[] = [];

    for (const declaration of this.bundleIndexComponent.getIndex().getDeclarations()) {
      candidatePaths.add(declaration.mainPath);
      for (const member of declaration.members) {
        candidatePaths.add(member.path);
        if (member.kind === BundleMemberKind.Folder) {
          folderPrefixes.push(`${member.path}/`);
        }
      }
    }

    /*
     * A declared folder covers everything under it. Only then are the row paths read at all, and only as
     * strings: the expensive per-row work stays limited to the rows that match.
     */
    if (folderPrefixes.length > 0) {
      for (const path of Object.keys(fileExplorerView.fileItems)) {
        if (folderPrefixes.some((prefix) => path.startsWith(prefix))) {
          candidatePaths.add(path);
        }
      }
    }

    for (const path of candidatePaths) {
      this.applyToPath(fileExplorerView, path);
    }
  }

  /**
   * Draws the rows the File Explorer has just attached, and only those.
   *
   * @param records - The mutation records.
   */
  private applyToAddedNodes(records: MutationRecord[]): void {
    const fileExplorerView = this.getFileExplorerView();
    if (!fileExplorerView) {
      return;
    }

    const paths = new Set<string>();
    for (const record of records) {
      for (const node of record.addedNodes) {
        // `instanceof Element` is false for a node of another window, such as a pop-out window.
        if (node.nodeType !== Node.ELEMENT_NODE) {
          continue;
        }
        const element = node as Element;
        collectDataPath(element, paths);
        for (const descendant of element.querySelectorAll(DATA_PATH_SELECTOR)) {
          collectDataPath(descendant, paths);
        }
      }
    }

    for (const path of paths) {
      this.applyToPath(fileExplorerView, path);
    }
  }

  private applyToPath(fileExplorerView: FileExplorerView, path: string): void {
    const treeItem = fileExplorerView.fileItems[path];
    if (!treeItem) {
      this.classedPaths.delete(path);
      return;
    }

    const index = this.bundleIndexComponent.getIndex();
    const { settings } = this.pluginSettingsComponent;

    const isMain = index.getDeclarationsOfMain(path).length > 0;
    const declarations = isMain ? [] : index.getDeclarationsOfMember(path);
    const isDependent = !isMain && declarations.length > 0;

    /*
     * A dependent claimed by even one unlocked bundle stays visible: unlocking is what splits a bundle
     * back into independent pieces, and a file cannot be half-hidden.
     */
    const isUnlocked = declarations.some((declaration) => settings.unlockedBundleMainPaths.includes(declaration.mainPath));
    const isDimmed = isDependent && isUnlocked;
    const isHidden = isDependent && !isUnlocked && settings.shouldHideDependentsInFileExplorer;

    treeItem.selfEl.toggleClass(MAIN_CSS_CLASS, isMain);
    treeItem.selfEl.toggleClass(DEPENDENT_CSS_CLASS, isDimmed);
    treeItem.el.toggleClass(HIDDEN_CSS_CLASS, isHidden);

    if (isMain || isDimmed || isHidden) {
      this.classedPaths.add(path);
    } else {
      this.classedPaths.delete(path);
    }
  }

  private disconnectObserver(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.observedContainer = null;
  }

  private getFileExplorerView(): FileExplorerView | null {
    return getLoadedViewOfType(this.app, FILE_EXPLORER_VIEW_TYPE);
  }

  /**
   * Watches the File Explorer's DOM, and follows the explorer when it is closed and reopened.
   *
   * The explorer builds rows on demand — expanding a folder or scrolling a long list attaches elements this
   * component has never seen, and neither the vault nor the index has anything to say about it. So the DOM
   * itself is what to watch. Each row carries its path in `data-path`, which is how an attached row is
   * matched to its tree item without visiting any other.
   */
  private observeFileExplorer(): void {
    const container = this.getFileExplorerView()?.containerEl ?? null;
    if (container === this.observedContainer) {
      return;
    }

    this.disconnectObserver();
    if (!container) {
      return;
    }

    const observer = new MutationObserver((records) => {
      this.applyToAddedNodes(records);
    });
    observer.observe(container, { childList: true, subtree: true });
    this.observer = observer;
    this.observedContainer = container;
  }
}

function collectDataPath(element: Element, paths: Set<string>): void {
  const path = element.getAttribute(DATA_PATH_ATTRIBUTE);
  if (path !== null) {
    paths.add(path);
  }
}
