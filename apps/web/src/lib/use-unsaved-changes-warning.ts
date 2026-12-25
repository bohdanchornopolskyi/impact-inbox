"use client";

import { useEffect } from "react";

const MESSAGE = "You have unsaved changes. Leave without saving?";

/** Asks before a reload, a closed tab or a link click drops unsaved edits. */
export function useUnsavedChangesWarning(hasUnsavedChanges: boolean) {
  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }

    function confirmUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    function confirmLink(event: MouseEvent) {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      const opensElsewhere =
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        link?.target === "_blank" ||
        link?.origin !== window.location.origin;

      if (link && !opensElsewhere && !window.confirm(MESSAGE)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", confirmUnload);
    // Capture on window runs before next/link starts the navigation.
    window.addEventListener("click", confirmLink, true);
    return () => {
      window.removeEventListener("beforeunload", confirmUnload);
      window.removeEventListener("click", confirmLink, true);
    };
  }, [hasUnsavedChanges]);
}
