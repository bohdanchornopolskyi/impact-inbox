"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { useStore } from "zustand";
import type { TemplateBlock, TemplateData } from "@repo/shared";
import { findBlock } from "@repo/shared";
import { useToast } from "@/components/ui/toast";
import {
  useRestoreTemplateRevision,
  useSaveTemplateRevision,
} from "@/lib/templates/template-hooks";
import { executeWorkingCopyWrite } from "@/lib/templates/working-copy-persistence";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  createBuilderStore,
  toToken,
  type BuilderState,
  type BuilderStore,
} from "./builder-store";
import {
  createWriteErrorHandlers,
  BuilderPersistence,
  TemplateConflictHandler,
} from "./builder-persistence";

type BuilderContextValue = {
  store: BuilderStore;
  /** Persists the working copy if dirty. Returns false on failure (incl. 409). */
  flush: () => Promise<boolean>;
};

const BuilderContext = createContext<BuilderContextValue | null>(null);

type BuilderProviderProps = {
  template: TemplateData;
  canEdit: boolean;
  children: React.ReactNode;
};

export function BuilderProvider({
  template,
  canEdit,
  children,
}: BuilderProviderProps) {
  const { workspace } = useWorkspace();
  const brandKit = workspace.brandKit ?? null;
  const { physicalAddress } = workspace;
  const storeRef = useRef<BuilderStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = createBuilderStore(canEdit, brandKit, physicalAddress);
  }
  const store = storeRef.current;
  const flush = useRef<() => Promise<boolean>>(() => Promise.resolve(true));

  useEffect(() => {
    store.getState().setBrandKit(brandKit);
  }, [brandKit, store]);

  useEffect(() => {
    store.getState().setPhysicalAddress(physicalAddress);
  }, [physicalAddress, store]);

  const valueRef = useRef<BuilderContextValue | null>(null);
  if (!valueRef.current) {
    valueRef.current = {
      store,
      flush: () => flush.current(),
    };
  }

  return (
    <BuilderContext.Provider value={valueRef.current}>
      <BuilderPersistence store={store} template={template} flushRef={flush} />
      {children}
      <TemplateConflictHandler store={store} />
    </BuilderContext.Provider>
  );
}

function useBuilderContext(): BuilderContextValue {
  const context = useContext(BuilderContext);
  if (!context) {
    throw new Error("useBuilder must be used within BuilderProvider");
  }
  return context;
}

/**
 * Subscribe to a slice of builder state or an action. Reading narrow slices
 * (`useBuilder(s => s.selectedBlockId)`) keeps re-renders scoped (ADR 0009).
 */
export function useBuilder<T>(selector: (state: BuilderState) => T): T {
  const { store } = useBuilderContext();
  return useStore(store, selector);
}

export function useBuilderStore(): BuilderStore {
  return useBuilderContext().store;
}

export function useSelectedBlock(): TemplateBlock | undefined {
  return useBuilder((s) => {
    if (!s.selectedBlockId) {
      return undefined;
    }

    return findBlock(s.content, s.selectedBlockId)?.block;
  });
}

/** Explicit-Save flush of the working copy. Returns false on failure (incl. 409). */
export function useBuilderFlush(): () => Promise<boolean> {
  return useBuilderContext().flush;
}

export function useApplyTemplateRename(): (
  template: Pick<TemplateData, "name" | "updatedAt">,
) => void {
  const { store } = useBuilderContext();
  return (template) => {
    store.getState().applyRename(template);
  };
}

/**
 * Conflict-aware Save: persists the working copy and snapshots a revision in one
 * transaction (ADR 0010), then adopts the server's content/updatedAt.
 */
export function useSaveRevision(): {
  saveRevision: () => Promise<boolean>;
  isPending: boolean;
} {
  const { store } = useBuilderContext();
  const { showToast, showError } = useToast();
  const templateId = useBuilder((s) => s.templateId);
  const save = useSaveTemplateRevision(templateId);

  async function saveRevision(): Promise<boolean> {
    const state = store.getState();
    if (!state.canEdit || state.saveState === "saving") {
      return true;
    }

    return executeWorkingCopyWrite({
      store,
      write: () =>
        save.mutateAsync({
          content: state.content,
          expectedUpdatedAt: state.updatedAt,
        }),
      onSuccess: (template) => {
        store.getState().markSaved(toToken(template.updatedAt));
        showToast("Version saved");
      },
      handlers: createWriteErrorHandlers(store, (message) => showError(message)),
      fallbackMessage: "Could not save version",
    });
  }

  return { saveRevision, isPending: save.isPending };
}

/** Conflict-aware revision restore. Adopts the restored template on success. */
export function useRestoreRevision(): {
  restore: (revisionId: string) => Promise<boolean>;
  isPending: boolean;
} {
  const { store } = useBuilderContext();
  const { showToast, showError } = useToast();
  const templateId = useBuilder((s) => s.templateId);
  const restoreMutation = useRestoreTemplateRevision(templateId);

  async function restore(revisionId: string): Promise<boolean> {
    const state = store.getState();

    return executeWorkingCopyWrite({
      store,
      markSaving: false,
      write: () =>
        restoreMutation.mutateAsync({
          revisionId,
          expectedUpdatedAt: state.updatedAt,
        }),
      onSuccess: (template) => {
        store.getState().applyServerTemplate(template);
        store.getState().selectBlock(null);
        store.getState().setInspectorMode("templateSettings");
        showToast("Version restored");
      },
      handlers: createWriteErrorHandlers(store, (message) => showError(message)),
      fallbackMessage: "Could not restore version",
    });
  }

  return { restore, isPending: restoreMutation.isPending };
}
