"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { TemplateData } from "@repo/shared";
import { useToast } from "@/components/ui/toast";
import { useUpdateTemplate } from "@/lib/templates/template-hooks";
import {
  nextLoadedTemplateAction,
  handleWriteConflict,
  subscribeAutosave,
} from "@/lib/templates/working-copy-persistence";
import { TemplateConflictModal } from "./modals/template-conflict-modal";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import { getTemplate } from "@/lib/api/templates-api";
import { toToken, type BuilderStore } from "./builder-store";

export function createWriteErrorHandlers(
  store: BuilderStore,
  showError: (message: string) => void,
) {
  return {
    onConflict: () => handleWriteConflict(store),
    onError: (message: string) => showError(message),
  };
}

export function BuilderPersistence({
  store,
  template,
  flushRef,
}: {
  store: BuilderStore;
  template: TemplateData;
  flushRef: { current: () => Promise<boolean> };
}) {
  const { mutateAsync: updateTemplateAsync } = useUpdateTemplate(template.id);
  const { showError } = useToast();
  const autosaveRef = useRef<ReturnType<typeof subscribeAutosave> | null>(null);

  useEffect(() => {
    const state = store.getState();
    const action = nextLoadedTemplateAction(state, {
      id: template.id,
      updatedAt: toToken(template.updatedAt),
    });

    if (action === "init") {
      state.init(template);
    } else if (action === "adopt") {
      state.applyServerTemplate(template);
    }

    autosaveRef.current?.markInitialized();
  }, [store, template]);

  useEffect(() => {
    const autosave = subscribeAutosave(
      store,
      async (input) => {
        const result = await updateTemplateAsync(input);
        return { updatedAt: toToken(result.updatedAt) };
      },
      createWriteErrorHandlers(store, (message) => showError(message)),
    );
    autosaveRef.current = autosave;
    autosave.markInitialized();
    flushRef.current = autosave.flush;

    return () => {
      autosave.dispose();
      autosaveRef.current = null;
    };
  }, [store, updateTemplateAsync, showError, flushRef]);

  useEffect(() => {
    function confirmUnload(event: BeforeUnloadEvent) {
      if (store.getState().saveState !== "synced") {
        event.preventDefault();
      }
    }

    window.addEventListener("beforeunload", confirmUnload);
    return () => window.removeEventListener("beforeunload", confirmUnload);
  }, [store]);

  return null;
}

export function TemplateConflictHandler({ store }: { store: BuilderStore }) {
  const conflictOpen = useStore(store, (s) => s.conflictOpen);
  const templateId = useStore(store, (s) => s.templateId);
  const { token } = useSession();
  const { workspace } = useWorkspace();
  const reloadingRef = useRef(false);
  const [isReloading, setIsReloading] = useState(false);

  async function handleReload() {
    if (!token || reloadingRef.current) {
      return;
    }

    reloadingRef.current = true;
    setIsReloading(true);
    try {
      const template = await getTemplate(token, workspace.id, templateId);
      store.getState().init(template);
      store.getState().setConflictOpen(false);
    } finally {
      reloadingRef.current = false;
      setIsReloading(false);
    }
  }

  return (
    <TemplateConflictModal
      open={conflictOpen}
      onReload={() => void handleReload()}
      isReloading={isReloading}
    />
  );
}
