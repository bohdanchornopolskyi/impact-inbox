"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Ellipsis,
  Info,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  InspectorPanel,
  InspectorPanelBody,
  InspectorPanelHeader,
  InspectorPanelScroll,
  InspectorPanelTabs,
} from "@repo/ui/client";
import {
  blockNudgeAvailability,
  canRemoveBlock,
  findBlock,
  getBlockTypeLabel,
  type TemplateBlockType,
  type TemplateContentData,
} from "@repo/shared";
import { useBuilder, useBuilderStore } from "./builder-provider";
import { builderShortcutLabel } from "./builder-shortcut";
import { TemplateBlockIcon } from "./block-icons";
import { selectionSiblingContext } from "./canvas/selection-path";
import { BlockInspector } from "./inspector/block-inspector";
import { widthForPickedImage } from "./inspector/image-display-width";
import {
  canPickImageFromLibrary,
  libraryImageProps,
  libraryImageSrc,
} from "./inspector/library-image-target";
import { ImageLibraryProvider } from "./inspector/image-library-context";
import { ImageLibraryPanel } from "./inspector/image-library-panel";
import { TemplateSettingsInspector } from "./inspector/template-settings-inspector";
import { TemplateCampaignSettings } from "./inspector/template-campaign-settings";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { moduleSaveTargetState } from "./module-save-target";

function readSelectedType(
  content: TemplateContentData,
  selectedBlockId: string | null,
): TemplateBlockType | undefined {
  if (!selectedBlockId) {
    return undefined;
  }

  return findBlock(content, selectedBlockId)?.block.type;
}

function InspectorLibraryPanel({
  canEdit,
  onBack,
  onPick,
}: {
  canEdit: boolean;
  onBack: () => void;
  onPick: (url: string) => void;
}) {
  const currentSrc = useBuilder((s) =>
    libraryImageSrc(s.content, s.selectedBlockId),
  );

  return (
    <ImageLibraryPanel
      currentSrc={currentSrc}
      canEdit={canEdit}
      onBack={onBack}
      onPick={onPick}
    />
  );
}

export function BuilderInspectorPanel() {
  const store = useBuilderStore();
  const inspectorMode = useBuilder((s) => s.inspectorMode);
  const canEdit = useBuilder((s) => s.canEdit);
  const selectedBlockId = useBuilder((s) => s.selectedBlockId);
  const selectedType = useBuilder((s) =>
    readSelectedType(s.content, s.selectedBlockId),
  );
  const siblingContext = useBuilder((s) =>
    selectionSiblingContext(s.content, s.selectedBlockId),
  );
  const [libraryBlockId, setLibraryBlockId] = useState<string | null>(null);
  const showLibrary =
    inspectorMode === "block" &&
    selectedBlockId !== null &&
    libraryBlockId === selectedBlockId &&
    selectedType !== undefined &&
    canPickImageFromLibrary(selectedType);
  const showBlockChrome =
    inspectorMode === "block" &&
    selectedBlockId !== null &&
    selectedType !== undefined &&
    !showLibrary;

  function closeLibrary() {
    setLibraryBlockId(null);
  }

  function openLibrary() {
    const { content, selectedBlockId: blockId } = store.getState();
    const type = readSelectedType(content, blockId);
    if (!blockId || !type || !canPickImageFromLibrary(type)) {
      return;
    }
    setLibraryBlockId(blockId);
  }

  function pickLibraryImage(url: string) {
    const {
      content,
      selectedBlockId: blockId,
      canEdit: editable,
      updateBlockProps,
    } = store.getState();
    const type = readSelectedType(content, blockId);
    if (!blockId || !editable || !type || !canPickImageFromLibrary(type)) {
      return;
    }

    if (type === "section") {
      const props = libraryImageProps(type, url);
      if (props) {
        const found = findBlock(content, blockId);
        const hasColor =
          found?.block.type === "section" &&
          Boolean(found.block.styles?.backgroundColor);
        store.getState().updateBlock(blockId, {
          props,
          styles: hasColor ? { backgroundColor: undefined } : undefined,
        });
      }
      closeLibrary();
      return;
    }

    if (type === "video") {
      const props = libraryImageProps(type, url);
      if (props) {
        updateBlockProps(blockId, props);
      }
      closeLibrary();
      return;
    }

    void widthForPickedImage(url, type, content.settings.width).then(
      (width) => {
        const props = libraryImageProps(type, url, width);
        if (props) {
          updateBlockProps(blockId, props);
        }
        closeLibrary();
      },
    );
  }

  return (
    <ImageLibraryProvider open={openLibrary}>
      <InspectorPanel>
        <InspectorModeTabs onModeChange={closeLibrary} />
        {showBlockChrome && selectedType ? (
          <InspectorPanelHeader
            icon={<TemplateBlockIcon type={selectedType} />}
            title={getBlockTypeLabel(selectedType)}
            context={siblingContext}
            actions={
              canEdit && selectedBlockId ? (
                <InspectorHeaderActions blockId={selectedBlockId} />
              ) : undefined
            }
          />
        ) : null}
        {inspectorMode === "templateSettings" ? (
          <p className="flex shrink-0 items-center gap-2 border-b border-border bg-bg px-4 py-3 text-xs leading-snug text-text-2">
            <Info className="size-3.5 shrink-0 text-text-3" strokeWidth={1.5} />
            Every block uses these unless you change it in the Block tab.
          </p>
        ) : null}
        <InspectorPanelBody>
          {showLibrary ? (
            <InspectorLibraryPanel
              canEdit={canEdit}
              onBack={closeLibrary}
              onPick={pickLibraryImage}
            />
          ) : (
            <InspectorPanelScroll>
              {inspectorMode === "templateSettings" ? (
                <TemplateSettingsInspector />
              ) : inspectorMode === "settings" ? (
                <TemplateCampaignSettings />
              ) : (
                <BlockInspector />
              )}
            </InspectorPanelScroll>
          )}
        </InspectorPanelBody>
      </InspectorPanel>
    </ImageLibraryProvider>
  );
}

function InspectorModeTabs({ onModeChange }: { onModeChange: () => void }) {
  const inspectorMode = useBuilder((s) => s.inspectorMode);
  const setInspectorMode = useBuilder((s) => s.setInspectorMode);
  const selectBlock = useBuilder((s) => s.selectBlock);

  return (
    <InspectorPanelTabs
      aria-label="Inspector"
      value={inspectorMode}
      onChange={(value) => {
        onModeChange();
        if (value === "templateSettings" || value === "settings") {
          setInspectorMode(value);
          selectBlock(null);
          return;
        }
        setInspectorMode("block");
      }}
      options={[
        { value: "block", label: "Block" },
        { value: "templateSettings", label: "Styles" },
        { value: "settings", label: "Settings" },
      ]}
    />
  );
}

function InspectorHeaderActions({ blockId }: { blockId: string }) {
  const duplicateBlock = useBuilder((s) => s.duplicateBlock);
  const removeBlock = useBuilder((s) => s.removeBlock);
  const nudgeBlock = useBuilder((s) => s.nudgeBlock);
  const copyBlockStyle = useBuilder((s) => s.copyBlockStyle);
  const pasteBlockStyle = useBuilder((s) => s.pasteBlockStyle);
  const resetBlockStyles = useBuilder((s) => s.resetBlockStyles);
  const openSaveLibrary = useBuilder((s) => s.openSaveLibrary);
  const styleClipboard = useBuilder((s) => s.styleClipboard);
  const canMoveUp = useBuilder(
    (s) => blockNudgeAvailability(s.content, blockId).up,
  );
  const canMoveDown = useBuilder(
    (s) => blockNudgeAvailability(s.content, blockId).down,
  );
  const canRemove = useBuilder((s) => canRemoveBlock(s.content, blockId));
  const isColumn = useBuilder(
    (s) => readSelectedType(s.content, blockId) === "column",
  );
  const saveTarget = useBuilder((s) =>
    moduleSaveTargetState(s.content, s.selectedBlockId),
  );
  const [resetOpen, setResetOpen] = useState(false);

  return (
    <>
      <DropdownMenu
        align="end"
        aria-label="Block actions"
        trigger={<Ellipsis className="size-4" strokeWidth={1.5} />}
        items={[
          {
            label: "Duplicate",
            shortcut: builderShortcutLabel("duplicate"),
            icon: <Copy strokeWidth={1.5} />,
            onSelect: () => duplicateBlock(blockId),
          },
          {
            label: "Copy style",
            shortcut: builderShortcutLabel("copy-style"),
            icon: <ClipboardCopy strokeWidth={1.5} />,
            onSelect: () => copyBlockStyle(blockId),
          },
          {
            label: "Paste style",
            shortcut: builderShortcutLabel("paste-style"),
            icon: <ClipboardPaste strokeWidth={1.5} />,
            disabled: styleClipboard === null,
            onSelect: () => pasteBlockStyle(blockId),
          },
          {
            label: isColumn ? "Move left" : "Move up",
            shortcut: builderShortcutLabel("move-up"),
            icon: isColumn ? (
              <ArrowLeft strokeWidth={1.5} />
            ) : (
              <ArrowUp strokeWidth={1.5} />
            ),
            separatorBefore: true,
            disabled: !canMoveUp,
            onSelect: () => nudgeBlock(blockId, -1),
          },
          {
            label: isColumn ? "Move right" : "Move down",
            shortcut: builderShortcutLabel("move-down"),
            icon: isColumn ? (
              <ArrowRight strokeWidth={1.5} />
            ) : (
              <ArrowDown strokeWidth={1.5} />
            ),
            disabled: !canMoveDown,
            onSelect: () => nudgeBlock(blockId, 1),
          },
          {
            label: "Save to library",
            shortcut: builderShortcutLabel("save-library"),
            icon: <BookmarkPlus strokeWidth={1.5} />,
            separatorBefore: true,
            disabled: saveTarget !== "ready",
            onSelect: openSaveLibrary,
          },
          {
            label: "Reset styles…",
            icon: <RotateCcw strokeWidth={1.5} />,
            onSelect: () => setResetOpen(true),
          },
          {
            label: "Delete block",
            shortcut: builderShortcutLabel("delete"),
            icon: <Trash2 strokeWidth={1.5} />,
            separatorBefore: true,
            destructive: true,
            disabled: !canRemove,
            onSelect: () => removeBlock(blockId),
          },
        ]}
      />
      <ConfirmModal
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset styles?"
        description="Clears colors, spacing, and borders on this block. Template defaults apply again. You can undo with ⌘Z."
        confirmLabel="Reset styles"
        isPending={false}
        onConfirm={() => {
          resetBlockStyles(blockId);
          setResetOpen(false);
        }}
      />
    </>
  );
}
