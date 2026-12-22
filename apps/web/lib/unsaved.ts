"use client";

import { useEffect } from "react";

const QUESTION = "You have unsaved changes. Leave without saving?";

/** The parts of the Navigation API used here; TypeScript's DOM types do not have it yet. */
type HistoryNavigation = Event & { navigationType: string };

/**
 * While `unsaved`, asks before the page is left: closing or reloading the tab, following a link in the app, and going
 * back or forward (in browsers with the Navigation API).
 */
export function useUnsavedWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    // Captured before Next's own click handler, so a refused click goes nowhere.
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a");
      const leaves = link && link.target !== "_blank" && link.origin === location.origin && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
      if (leaves && !confirm(QUESTION)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onNavigate = (event: Event) => {
      if ((event as HistoryNavigation).navigationType === "traverse" && event.cancelable && !confirm(QUESTION)) event.preventDefault();
    };
    const navigation = (window as { navigation?: EventTarget }).navigation;
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    navigation?.addEventListener("navigate", onNavigate);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      navigation?.removeEventListener("navigate", onNavigate);
    };
  }, [unsaved]);
}
