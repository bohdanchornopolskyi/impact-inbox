"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useBuilderStore } from "../builder-provider";
import type {
  RichtextCancelMessage,
  RichtextCommitMessage,
  RichtextFormatCommandMessage,
  RichtextFormatStateData,
  RichtextHeadingTag,
  RichtextLinkCloseMessage,
  RichtextLinkOpenMessage,
  RichtextSetHeadingMessage,
} from "./canvas-bridge-protocol";

export type RichtextEditSession = {
  blockId: string;
};

export type RichtextFormatState = RichtextFormatStateData;

export type RichtextLinkField = { blockId: string; href: string };

export type RichtextCommand =
  | RichtextFormatCommandMessage
  | RichtextSetHeadingMessage
  | RichtextLinkOpenMessage
  | RichtextLinkCloseMessage
  | RichtextCommitMessage
  | RichtextCancelMessage;

type RichtextCommandSink = (command: RichtextCommand) => void;

const EMPTY_FORMAT_STATE: RichtextFormatState = {
  bold: false,
  italic: false,
  underline: false,
  heading: "p",
};

type RichtextCanvasEditContextValue = {
  session: RichtextEditSession | null;
  formatState: RichtextFormatState;
  linkField: RichtextLinkField | null;
  startEdit: (session: RichtextEditSession) => void;
  endEdit: () => void;
  registerCommandSink: (sink: RichtextCommandSink | null) => void;
  setFormatState: (next: RichtextFormatState) => void;
  setLinkField: (next: RichtextLinkField | null) => void;
  toggleBold: (blockId: string) => void;
  toggleItalic: (blockId: string) => void;
  toggleUnderline: (blockId: string) => void;
  openLinkField: (blockId: string) => void;
  closeLinkField: () => void;
  setLink: (blockId: string, url: string) => void;
  insertBulletList: (blockId: string) => void;
  insertNumberedList: (blockId: string) => void;
  setHeading: (blockId: string, tag: RichtextHeadingTag) => void;
  commitEdit: () => void;
};

const RichtextCanvasEditContext =
  createContext<RichtextCanvasEditContextValue | null>(null);

export function RichtextCanvasEditProvider({ children }: { children: ReactNode }) {
  const store = useBuilderStore();
  const [session, setSession] = useState<RichtextEditSession | null>(null);
  const [formatState, setFormatState] =
    useState<RichtextFormatState>(EMPTY_FORMAT_STATE);
  const [linkField, setLinkField] = useState<RichtextLinkField | null>(null);
  const sinkRef = useRef<RichtextCommandSink | null>(null);

  const registerCommandSink = useCallback(
    (sink: RichtextCommandSink | null) => {
      sinkRef.current = sink;
    },
    [],
  );

  const send = useCallback((command: RichtextCommand) => {
    sinkRef.current?.(command);
  }, []);

  const startEdit = useCallback((next: RichtextEditSession) => {
    setSession(next);
    store.getState().selectBlock(next.blockId);
    store.getState().setInspectorMode("block");
  }, [store]);

  const endEdit = useCallback(() => {
    setSession(null);
    setFormatState(EMPTY_FORMAT_STATE);
    setLinkField(null);
  }, []);

  const sendFormat = useCallback(
    (blockId: string, command: string, value?: string) => {
      send({ type: "richtext-format", blockId, command, value });
    },
    [send],
  );

  const toggleBold = useCallback(
    (blockId: string) => {
      sendFormat(blockId, "bold");
    },
    [sendFormat],
  );

  const toggleItalic = useCallback(
    (blockId: string) => {
      sendFormat(blockId, "italic");
    },
    [sendFormat],
  );

  const toggleUnderline = useCallback(
    (blockId: string) => {
      sendFormat(blockId, "underline");
    },
    [sendFormat],
  );

  const openLinkField = useCallback(
    (blockId: string) => {
      send({ type: "richtext-link-open", blockId });
    },
    [send],
  );

  const closeLinkField = useCallback(() => {
    setLinkField(null);
    send({ type: "richtext-link-close" });
  }, [send]);

  const setLink = useCallback(
    (blockId: string, url: string) => {
      const trimmed = url.trim();
      setLinkField(null);
      sendFormat(
        blockId,
        trimmed ? "createLink" : "unlink",
        trimmed || undefined,
      );
    },
    [sendFormat],
  );

  const insertBulletList = useCallback(
    (blockId: string) => {
      sendFormat(blockId, "insertUnorderedList");
    },
    [sendFormat],
  );

  const insertNumberedList = useCallback(
    (blockId: string) => {
      sendFormat(blockId, "insertOrderedList");
    },
    [sendFormat],
  );

  const setHeading = useCallback(
    (blockId: string, tag: RichtextHeadingTag) => {
      send({ type: "richtext-set-heading", blockId, tag });
    },
    [send],
  );

  const commitEdit = useCallback(() => {
    send({ type: "richtext-commit" });
  }, [send]);

  const value = useMemo(
    () => ({
      session,
      formatState,
      linkField,
      startEdit,
      endEdit,
      registerCommandSink,
      setFormatState,
      setLinkField,
      toggleBold,
      toggleItalic,
      toggleUnderline,
      openLinkField,
      closeLinkField,
      setLink,
      insertBulletList,
      insertNumberedList,
      setHeading,
      commitEdit,
    }),
    [
      session,
      formatState,
      linkField,
      startEdit,
      endEdit,
      registerCommandSink,
      toggleBold,
      toggleItalic,
      toggleUnderline,
      openLinkField,
      closeLinkField,
      setLink,
      insertBulletList,
      insertNumberedList,
      setHeading,
      commitEdit,
    ],
  );

  return (
    <RichtextCanvasEditContext.Provider value={value}>
      {children}
    </RichtextCanvasEditContext.Provider>
  );
}

export function useRichtextCanvasEdit(): RichtextCanvasEditContextValue {
  const context = useContext(RichtextCanvasEditContext);
  if (!context) {
    throw new Error(
      "useRichtextCanvasEdit must be used within RichtextCanvasEditProvider",
    );
  }
  return context;
}
