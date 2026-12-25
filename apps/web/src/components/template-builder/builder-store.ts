import { createStore, type StoreApi } from "zustand";
import type {
  BrandKitData,
  BlockStyles,
  ContentBlockType,
  PhysicalAddressData,
  SectionBlock,
  TemplateContentData,
  TemplateData,
  NudgeDirection,
} from "@repo/shared";
import {
  addColumn,
  addContentBlock,
  addRow,
  addSection,
  duplicateBlock,
  ensureDefaultStructure,
  findBlock,
  insertModuleSection,
  nudgeBlock as applyNudgeBlock,
  moveContentBlock,
  moveColumn,
  moveRow,
  moveSection,
  removeBlock,
  stripAssetUrlFromContent,
  templateContentUsesAssetUrl,
  replaceBlockStyles,
  updateBlockProps,
  updateBlockStyles,
  updateSettings,
} from "@repo/shared";
import { clampZoom, ZOOM_DEFAULT } from "@repo/ui/client";
import {
  toUpdatedAtToken,
  type SaveState,
} from "@/lib/templates/working-copy-persistence";
import type { PreviewDevice } from "@/lib/templates/preview-device";
import { showError } from "@/stores/toast-store";
import {
  applyBuilderMutation,
  type InspectorMode,
} from "./apply-builder-mutation";
import {
  EMPTY_SECTION_SAVE_ERROR,
  moduleSaveTargetState,
} from "./module-save-target";
import {
  beginHistorySession,
  clearBuilderHistory,
  commitHistorySession,
  createEmptyBuilderHistory,
  recordHistoryEntry,
  redoHistory,
  revertHistorySession,
  undoHistory,
  type BuilderHistoryState,
} from "./builder-edit-history";

type ContentHistoryOptions = {
  history?: "record" | "skip" | "coalesce";
  coalesceKey?: string;
};

export type BuilderState = {
  templateId: string;
  name: string;
  content: TemplateContentData;
  /** Last-known optimistic-concurrency token (ADR 0010). Serialized to ISO string on each write. */
  updatedAt: string;
  selectedBlockId: string | null;
  inspectorMode: InspectorMode;
  previewOpen: boolean;
  revisionsOpen: boolean;
  exportOpen: boolean;
  restoreRevisionId: string | null;
  previewDevice: PreviewDevice;
  previewZoom: number;
  saveState: SaveState;
  canEdit: boolean;
  conflictOpen: boolean;
  history: BuilderHistoryState;
  brandKit: BrandKitData | null;
  physicalAddress: PhysicalAddressData;

  init: (template: TemplateData) => void;
  applyServerTemplate: (template: TemplateData) => void;
  updateSettings: (
    settings: Partial<TemplateContentData["settings"]>,
    options?: ContentHistoryOptions,
  ) => void;
  updateBlockProps: (
    blockId: string,
    props: Record<string, unknown>,
    options?: ContentHistoryOptions,
  ) => void;
  updateBlockStyles: (
    blockId: string,
    styles: Partial<BlockStyles>,
    options?: ContentHistoryOptions,
  ) => void;
  updateBlock: (
    blockId: string,
    patch: {
      props?: Record<string, unknown>;
      styles?: Partial<BlockStyles>;
    },
    options?: ContentHistoryOptions,
  ) => void;
  addBlock: (columnId: string, blockType: ContentBlockType, index?: number) => void;
  removeBlock: (blockId: string) => void;
  duplicateBlock: (blockId: string) => void;
  nudgeBlock: (blockId: string, direction: NudgeDirection) => void;
  styleClipboard: BlockStyles | null;
  copyBlockStyle: (blockId: string) => void;
  pasteBlockStyle: (blockId: string) => void;
  resetBlockStyles: (blockId: string) => void;
  saveLibraryOpen: boolean;
  setSaveLibraryOpen: (open: boolean) => void;
  openSaveLibrary: () => void;
  moveBlock: (
    blockId: string,
    targetColumnId: string,
    targetIndex: number,
  ) => boolean;
  moveSection: (sectionId: string, targetIndex: number) => boolean;
  moveRow: (
    rowId: string,
    targetSectionId: string,
    targetIndex: number,
  ) => boolean;
  moveColumn: (
    columnId: string,
    targetRowId: string,
    targetIndex: number,
  ) => boolean;
  addSection: (index?: number) => void;
  addRow: (
    sectionId: string,
    index?: number,
    columnWidths?: readonly number[],
  ) => void;
  addColumn: (rowId: string, index?: number) => void;
  insertSavedModule: (moduleContent: SectionBlock, index?: number) => void;
  stripAssetUrl: (url: string) => void;
  selectBlock: (blockId: string | null) => void;
  setInspectorMode: (mode: InspectorMode) => void;
  setPreviewOpen: (open: boolean) => void;
  setRevisionsOpen: (open: boolean) => void;
  setExportOpen: (open: boolean) => void;
  setRestoreRevisionId: (revisionId: string | null) => void;
  setPreviewDevice: (device: PreviewDevice) => void;
  setPreviewZoom: (zoom: number) => void;
  setSaveState: (saveState: SaveState) => void;
  setConflictOpen: (open: boolean) => void;
  setBrandKit: (brandKit: BrandKitData | null) => void;
  setPhysicalAddress: (physicalAddress: PhysicalAddressData) => void;
  markSaved: (updatedAt: string) => void;
  applyRename: (template: Pick<TemplateData, "name" | "updatedAt">) => void;
  beginInlineEditSession: () => void;
  commitInlineEditSession: () => void;
  revertInlineEditSession: () => void;
  undo: () => void;
  redo: () => void;
};

export type BuilderStore = StoreApi<BuilderState>;

export function toToken(updatedAt: TemplateData["updatedAt"]): string {
  return toUpdatedAtToken(updatedAt);
}

export function createBuilderStore(
  canEdit: boolean,
  brandKit: BrandKitData | null,
  physicalAddress: PhysicalAddressData,
): BuilderStore {
  return createStore<BuilderState>((set, get) => {
    function withRecordedContent(
      mode: ContentHistoryOptions["history"],
      coalesceKey: string | undefined,
      apply: (state: BuilderState) => Partial<BuilderState> | null,
    ) {
      set((state) => {
        if (!state.canEdit) {
          return state;
        }

        const patch = apply(state);
        if (!patch) {
          return state;
        }

        let history = state.history;
        if (mode === "skip" || state.history.sessionBaseline) {
          history = state.history;
        } else if (mode === "coalesce") {
          history = recordHistoryEntry(state.history, state.content, {
            coalesceKey,
          });
        } else {
          history = recordHistoryEntry(state.history, state.content);
        }

        return {
          ...patch,
          history,
        };
      });
    }

    return {
      templateId: "",
      name: "",
      content: ensureDefaultStructure({
        version: 1,
        settings: { width: 600 },
        body: [],
      }),
      updatedAt: "",
      selectedBlockId: null,
      inspectorMode: "templateSettings",
      previewOpen: false,
      revisionsOpen: false,
      exportOpen: false,
      restoreRevisionId: null,
      previewDevice: "desktop",
      previewZoom: ZOOM_DEFAULT,
      saveState: "synced",
      canEdit,
      conflictOpen: false,
      history: createEmptyBuilderHistory(),
      brandKit,
      physicalAddress,
      styleClipboard: null,
      saveLibraryOpen: false,

      init: (template) =>
        set({
          templateId: template.id,
          name: template.name,
          content: ensureDefaultStructure(template.content),
          updatedAt: toToken(template.updatedAt),
          selectedBlockId: null,
          inspectorMode: "templateSettings",
          saveState: "synced",
          history: clearBuilderHistory(),
        }),

      applyServerTemplate: (template) =>
        set({
          name: template.name,
          content: ensureDefaultStructure(template.content),
          updatedAt: toToken(template.updatedAt),
          saveState: "synced",
          history: clearBuilderHistory(),
        }),

      updateSettings: (settings, options) =>
        withRecordedContent(
          options?.history ?? "coalesce",
          options?.coalesceKey ?? "settings",
          (state) => ({
            content: updateSettings(state.content, settings),
            saveState: "unsaved",
          }),
        ),
      updateBlockProps: (blockId, props, options) =>
        withRecordedContent(
          options?.history ?? "coalesce",
          options?.coalesceKey ?? `props:${blockId}`,
          (state) => ({
            content: updateBlockProps(state.content, blockId, props),
            saveState: "unsaved",
          }),
        ),
      updateBlockStyles: (blockId, styles, options) =>
        withRecordedContent(
          options?.history ?? "coalesce",
          options?.coalesceKey ?? `styles:${blockId}`,
          (state) => ({
            content: updateBlockStyles(state.content, blockId, styles),
            saveState: "unsaved",
          }),
        ),
      updateBlock: (blockId, patch, options) =>
        withRecordedContent(
          options?.history ?? "record",
          options?.coalesceKey,
          (state) => {
            if (!patch.props && !patch.styles) {
              return null;
            }

            const withStyles = patch.styles
              ? updateBlockStyles(state.content, blockId, patch.styles)
              : state.content;
            const content = patch.props
              ? updateBlockProps(withStyles, blockId, patch.props)
              : withStyles;

            return { content, saveState: "unsaved" };
          },
        ),
      addBlock: (columnId, blockType, index) =>
        withRecordedContent("record", undefined, (state) => {
          const outcome = addContentBlock(
            state.content,
            columnId,
            blockType,
            index,
            state.brandKit,
            state.physicalAddress,
          );
          return applyBuilderMutation(state, outcome, {
            selectInsertedBlock: true,
          });
        }),
      removeBlock: (blockId) =>
        withRecordedContent("record", undefined, (state) => {
          const outcome = removeBlock(state.content, blockId);
          if (!outcome.changed) {
            return null;
          }

          return {
            content: outcome.content,
            selectedBlockId:
              state.selectedBlockId &&
              findBlock(outcome.content, state.selectedBlockId)
                ? state.selectedBlockId
                : null,
            saveState: "unsaved",
          };
        }),
      duplicateBlock: (blockId) =>
        withRecordedContent("record", undefined, (state) =>
          applyBuilderMutation(state, duplicateBlock(state.content, blockId)),
        ),
      nudgeBlock: (blockId, direction) =>
        withRecordedContent("record", undefined, (state) =>
          applyBuilderMutation(
            state,
            applyNudgeBlock(state.content, blockId, direction),
          ),
        ),
      copyBlockStyle: (blockId) => {
        const found = findBlock(get().content, blockId);
        if (found) {
          set({ styleClipboard: found.block.styles ?? {} });
        }
      },
      pasteBlockStyle: (blockId) => {
        const clipboard = get().styleClipboard;
        if (!clipboard) {
          return;
        }
        withRecordedContent("record", undefined, (state) =>
          applyBuilderMutation(
            state,
            replaceBlockStyles(state.content, blockId, clipboard),
          ),
        );
      },
      resetBlockStyles: (blockId) =>
        withRecordedContent("record", undefined, (state) =>
          applyBuilderMutation(
            state,
            replaceBlockStyles(state.content, blockId, undefined),
          ),
        ),
      setSaveLibraryOpen: (open) => set({ saveLibraryOpen: open }),
      openSaveLibrary: () => {
        const { content, selectedBlockId } = get();
        if (moduleSaveTargetState(content, selectedBlockId) !== "ready") {
          showError(EMPTY_SECTION_SAVE_ERROR);
          return;
        }
        set({ saveLibraryOpen: true });
      },
      moveBlock: (blockId, targetColumnId, targetIndex) => {
        let changed = false;
        withRecordedContent("record", undefined, (state) => {
          const outcome = moveContentBlock(
            state.content,
            blockId,
            targetColumnId,
            targetIndex,
          );
          const next = applyBuilderMutation(state, outcome);
          if (!next) {
            return null;
          }
          changed = true;
          return next;
        });
        return changed;
      },
      moveSection: (sectionId, targetIndex) => {
        let changed = false;
        withRecordedContent("record", undefined, (state) => {
          const outcome = moveSection(state.content, sectionId, targetIndex);
          const next = applyBuilderMutation(state, outcome);
          if (!next) {
            return null;
          }
          changed = true;
          return next;
        });
        return changed;
      },
      moveRow: (rowId, targetSectionId, targetIndex) => {
        let changed = false;
        withRecordedContent("record", undefined, (state) => {
          const outcome = moveRow(
            state.content,
            rowId,
            targetSectionId,
            targetIndex,
          );
          const next = applyBuilderMutation(state, outcome);
          if (!next) {
            return null;
          }
          changed = true;
          return next;
        });
        return changed;
      },
      moveColumn: (columnId, targetRowId, targetIndex) => {
        let changed = false;
        withRecordedContent("record", undefined, (state) => {
          const outcome = moveColumn(
            state.content,
            columnId,
            targetRowId,
            targetIndex,
          );
          const next = applyBuilderMutation(state, outcome);
          if (!next) {
            return null;
          }
          changed = true;
          return next;
        });
        return changed;
      },
      addSection: (index) =>
        withRecordedContent("record", undefined, (state) => {
          const outcome = addSection(state.content, index, state.brandKit);
          return applyBuilderMutation(state, outcome, {
            selectInsertedBlock: true,
          });
        }),
      addRow: (sectionId, index, columnWidths) =>
        withRecordedContent("record", undefined, (state) => {
          const outcome = addRow(
            state.content,
            sectionId,
            index,
            state.brandKit,
            columnWidths,
          );
          return applyBuilderMutation(state, outcome, {
            selectInsertedBlock: true,
          });
        }),
      addColumn: (rowId, index) =>
        withRecordedContent("record", undefined, (state) => {
          const outcome = addColumn(
            state.content,
            rowId,
            index,
            state.brandKit,
          );
          return applyBuilderMutation(state, outcome, {
            selectInsertedBlock: true,
          });
        }),
      insertSavedModule: (moduleContent, index) =>
        withRecordedContent("record", undefined, (state) => {
          const outcome = insertModuleSection(
            state.content,
            moduleContent,
            index,
            state.physicalAddress,
          );
          return applyBuilderMutation(state, outcome, {
            selectInsertedBlock: true,
          });
        }),
      stripAssetUrl: (url) =>
        withRecordedContent("record", undefined, (state) => {
          if (!templateContentUsesAssetUrl(state.content, url)) {
            return null;
          }
          return {
            content: stripAssetUrlFromContent(state.content, url),
            saveState: "unsaved",
          };
        }),
      selectBlock: (blockId) =>
        set((state) => ({
          selectedBlockId: blockId,
          inspectorMode: blockId ? "block" : state.inspectorMode,
        })),
      setInspectorMode: (mode) => set({ inspectorMode: mode }),
      setPreviewOpen: (open) => set({ previewOpen: open }),
      setRevisionsOpen: (open) => set({ revisionsOpen: open }),
      setExportOpen: (open) => set({ exportOpen: open }),
      setRestoreRevisionId: (revisionId) =>
        set({ restoreRevisionId: revisionId }),
      setPreviewDevice: (device) => set({ previewDevice: device }),
      setPreviewZoom: (zoom) => set({ previewZoom: clampZoom(zoom) }),
      setSaveState: (saveState) => set({ saveState }),
      setConflictOpen: (open) => set({ conflictOpen: open }),
      setBrandKit: (brandKit) => set({ brandKit }),
      setPhysicalAddress: (physicalAddress) => set({ physicalAddress }),
      markSaved: (updatedAt) =>
        set((state) => ({
          updatedAt,
          saveState: state.saveState === "saving" ? "synced" : state.saveState,
        })),
      applyRename: (template) =>
        set({
          name: template.name,
          updatedAt: toToken(template.updatedAt),
        }),
      beginInlineEditSession: () =>
        set((state) => {
          if (!state.canEdit) {
            return state;
          }
          return {
            history: beginHistorySession(state.history, state.content),
          };
        }),
      commitInlineEditSession: () =>
        set((state) => ({
          history: commitHistorySession(state.history),
        })),
      revertInlineEditSession: () =>
        set((state) => {
          const reverted = revertHistorySession(state.history);
          if (!reverted.content) {
            return { history: reverted.history };
          }
          return {
            content: reverted.content,
            history: reverted.history,
            saveState: "unsaved",
          };
        }),
      undo: () => {
        const state = get();
        if (!state.canEdit) {
          return;
        }
        const result = undoHistory(state.history, state.content);
        if (!result) {
          return;
        }
        set({
          content: result.content,
          history: result.history,
          saveState: "unsaved",
        });
      },
      redo: () => {
        const state = get();
        if (!state.canEdit) {
          return;
        }
        const result = redoHistory(state.history, state.content);
        if (!result) {
          return;
        }
        set({
          content: result.content,
          history: result.history,
          saveState: "unsaved",
        });
      },
    };
  });
}
