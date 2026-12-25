"use client";

import { MoreHorizontal } from "lucide-react";
import type { OrganizationAssetData } from "@repo/shared";
import {
  BasePopover,
  Button,
  DropdownMenu,
  Input,
  LibraryTile,
} from "@repo/ui/client";

function formatBytes(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AssetCard({
  asset,
  isRenaming,
  renameDraft,
  canManage,
  canApplyToBlock,
  isUpdatePending,
  onPrimaryClick,
  onApply,
  onCopyUrl,
  onStartRename,
  onRenameDraftChange,
  onConfirmRename,
  onCancelRename,
  onRequestDelete,
}: {
  asset: OrganizationAssetData;
  isRenaming: boolean;
  renameDraft: string;
  canManage: boolean;
  canApplyToBlock: boolean;
  isUpdatePending: boolean;
  onPrimaryClick: (asset: OrganizationAssetData) => void;
  onApply: (asset: OrganizationAssetData) => void;
  onCopyUrl: (asset: OrganizationAssetData) => void;
  onStartRename: (asset: OrganizationAssetData) => void;
  onRenameDraftChange: (value: string) => void;
  onConfirmRename: () => void;
  onCancelRename: () => void;
  onRequestDelete: (asset: OrganizationAssetData) => void;
}) {
  const menuItems = [
    {
      label: "Use on selected block",
      disabled: !canApplyToBlock,
      onSelect: () => onApply(asset),
    },
    {
      label: "Copy URL",
      onSelect: () => onCopyUrl(asset),
    },
    ...(canManage
      ? [
          {
            label: "Rename",
            onSelect: () => onStartRename(asset),
          },
          {
            label: "Delete",
            destructive: true,
            separatorBefore: true,
            onSelect: () => {
              void onRequestDelete(asset);
            },
          },
        ]
      : []),
  ];

  return (
    <li className="group relative min-w-0" data-filter={asset.name.toLowerCase()}>
      <BasePopover.Root
        open={isRenaming}
        onOpenChange={(open, details) => {
          if (open) {
            details.cancel();
            return;
          }
          onCancelRename();
        }}
      >
        <div className="relative">
          <BasePopover.Trigger
            render={
              <button type="button" className="sr-only">
                Rename {asset.name}
              </button>
            }
          />
          <LibraryTile
            filename={asset.name}
            meta={formatBytes(asset.byteSize)}
            src={asset.url}
            onClick={() => onPrimaryClick(asset)}
            aria-label={
              canApplyToBlock
                ? `Use ${asset.name}`
                : `Copy URL for ${asset.name}`
            }
          />
          <div className="absolute top-1.5 right-1.5">
            <DropdownMenu
              align="end"
              aria-label={`Actions for ${asset.name}`}
              className="size-7 bg-surface/90 opacity-0 shadow-xs group-hover:opacity-100 group-focus-within:opacity-100"
              trigger={<MoreHorizontal className="size-3.5" strokeWidth={1.5} />}
              items={menuItems}
            />
          </div>
        </div>

        <BasePopover.Portal>
          <BasePopover.Positioner align="start" side="bottom" sideOffset={6}>
            <BasePopover.Popup className="z-50 w-64 rounded-md border border-border bg-surface p-3 shadow-md outline-none">
              <Input
                label="Name"
                autoFocus
                value={renameDraft}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => onRenameDraftChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void onConfirmRename();
                  }
                }}
              />
              <div className="mt-3 flex justify-end gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onCancelRename}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={!renameDraft.trim() || isUpdatePending}
                  onClick={() => void onConfirmRename()}
                >
                  Save
                </Button>
              </div>
            </BasePopover.Popup>
          </BasePopover.Positioner>
        </BasePopover.Portal>
      </BasePopover.Root>
    </li>
  );
}
