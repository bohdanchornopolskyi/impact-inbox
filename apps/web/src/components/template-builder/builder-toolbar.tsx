"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import {
  DeviceToggle,
  EditorBar,
  EditorBarCenter,
  EditorBarDivider,
  EditorBarEnd,
  EditorBarStart,
  Logo,
  SaveStatus,
  ZoomControl,
} from "@repo/ui/client";
import { AccountMenu } from "@/components/app/account-menu";
import { useWorkspace } from "@/contexts/workspace-context";
import { useBuilder, useBuilderFlush, useBuilderStore } from "./builder-provider";
import { BuilderToolbarActions } from "./builder-toolbar-actions";
import { InlineTemplateName } from "./inline-template-name";
import { useBuilderShortcuts } from "./use-builder-shortcuts";

const compactStatus = "max-2xl:[&_p]:sr-only";

function WorkingCopySyncStatus() {
  const saveState = useBuilder((s) => s.saveState);
  const flush = useBuilderFlush();

  if (saveState === "saving") {
    return (
      <SaveStatus tone="saving" label="Saving" className={compactStatus} />
    );
  }

  if (saveState === "error") {
    return (
      <SaveStatus
        tone="error"
        label="Couldn't save"
        onRetry={() => {
          void flush();
        }}
      />
    );
  }

  if (saveState === "unsaved") {
    return (
      <SaveStatus
        tone="unsaved"
        label="Unsaved changes"
        className={compactStatus}
      />
    );
  }

  return (
    <SaveStatus
      tone="saved"
      label="All changes saved"
      className={compactStatus}
    />
  );
}

function BuilderShortcutListener() {
  useBuilderShortcuts();
  return null;
}

function useConfirmLeave() {
  const store = useBuilderStore();

  return (event: { preventDefault: () => void }) => {
    if (
      store.getState().saveState === "error" &&
      !window.confirm("Your latest changes couldn't be saved. Leave anyway?")
    ) {
      event.preventDefault();
    }
  };
}

function HomeLink() {
  const { workspace } = useWorkspace();
  const confirmLeave = useConfirmLeave();

  return (
    <Link href={`/${workspace.slug}`} className="shrink-0" title="Home" onNavigate={confirmLeave}>
      <Logo compact showWordmark={false} />
    </Link>
  );
}

function TemplatesBackLink() {
  const { workspace } = useWorkspace();
  const confirmLeave = useConfirmLeave();

  return (
    <Link
      href={`/${workspace.slug}/templates`}
      onNavigate={confirmLeave}
      className="inline-flex h-7 items-center gap-1 rounded-sm px-2 text-sm font-medium text-text-2 hover:bg-surface-sunken hover:text-text"
      title="Changes autosave — leaving keeps your template"
    >
      <ChevronLeft className="size-3.75" strokeWidth={1.5} />
      <span className="max-[1400px]:sr-only">Templates</span>
    </Link>
  );
}

function BuilderPreviewControls() {
  const previewDevice = useBuilder((s) => s.previewDevice);
  const setPreviewDevice = useBuilder((s) => s.setPreviewDevice);
  const previewZoom = useBuilder((s) => s.previewZoom);
  const setPreviewZoom = useBuilder((s) => s.setPreviewZoom);

  return (
    <>
      <DeviceToggle
        value={previewDevice}
        onChange={setPreviewDevice}
        className="max-[1400px]:[&_button>span]:sr-only"
      />
      <ZoomControl value={previewZoom} onChange={setPreviewZoom} />
    </>
  );
}

export function BuilderToolbar() {
  return (
    <EditorBar>
      <EditorBarStart>
        <BuilderShortcutListener />
        <HomeLink />
        <TemplatesBackLink />
        <EditorBarDivider />
        <InlineTemplateName />
        <WorkingCopySyncStatus />
      </EditorBarStart>
      <EditorBarCenter>
        <BuilderPreviewControls />
      </EditorBarCenter>
      <EditorBarEnd>
        <BuilderToolbarActions />
        <EditorBarDivider />
        <AccountMenu />
      </EditorBarEnd>
    </EditorBar>
  );
}
