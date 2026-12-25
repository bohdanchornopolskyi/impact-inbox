"use client";

import { useRef, useState, type ReactElement, type RefObject } from "react";
import {
  ALL_MERGE_TAGS,
  CONTACT_MERGE_TAGS,
  RESERVED_MERGE_TAGS,
  formatMergeTag,
} from "@repo/shared";
import { BasePopover, MergeTagPopover } from "@repo/ui/client";
import { insertAtSelection } from "./insert-at-selection";

const MERGE_TAG_GROUPS = [
  { label: "Contact", tags: CONTACT_MERGE_TAGS },
  { label: "Organization", tags: RESERVED_MERGE_TAGS },
];

type TagDraft = {
  tag: string;
  fallback: string;
};

function focusFallback(node: HTMLElement | null) {
  node?.querySelector("input")?.focus({ preventScroll: true });
}

/** Merge-tag list that writes the chosen tag into a field at its caret. */
export function MergeTagPicker({
  trigger,
  inputRef,
  onInsert,
}: {
  trigger: ReactElement;
  inputRef: RefObject<HTMLInputElement | null>;
  /** Receives the whole new field value. */
  onInsert: (value: string) => void;
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const insertedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<TagDraft | null>(null);
  const selected = ALL_MERGE_TAGS.find((entry) => entry.tag === draft?.tag);

  function close() {
    setOpen(false);
    setDraft(null);
  }

  function insert({ tag, fallback }: TagDraft) {
    const input = inputRef.current;
    if (!input) {
      return;
    }

    const next = insertAtSelection(
      input.value,
      formatMergeTag(tag, fallback),
      input.selectionStart,
      input.selectionEnd,
    );
    insertedRef.current = true;
    onInsert(next.value);
    close();
    // Setting the value moves the caret to the end, so place it after the render.
    requestAnimationFrame(() =>
      input.setSelectionRange(next.caret, next.caret),
    );
  }

  return (
    <BasePopover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          insertedRef.current = false;
        }
        setOpen(next);
        setDraft(null);
      }}
    >
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner align="end" sideOffset={6} className="z-50">
          <BasePopover.Popup
            ref={popupRef}
            aria-label="Merge tags"
            finalFocus={() => (insertedRef.current ? inputRef.current : true)}
            className="max-h-72 overflow-y-auto rounded-md border border-border bg-surface p-1.5 shadow-[0_8px_24px_#0f172a1f] outline-none"
          >
            {draft && selected ? (
              <div
                ref={focusFallback}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.nativeEvent.isComposing &&
                    event.target instanceof HTMLInputElement
                  ) {
                    event.preventDefault();
                    insert(draft);
                  }
                }}
              >
                <MergeTagPopover
                  label={selected.label}
                  fallback={draft.fallback}
                  onFallbackChange={(fallback) =>
                    setDraft({ tag: draft.tag, fallback })
                  }
                  onChangeField={() => {
                    // The button that has focus is about to unmount.
                    popupRef.current?.focus();
                    setDraft(null);
                  }}
                  onCancel={close}
                  onInsert={() => insert(draft)}
                />
              </div>
            ) : (
              <div className="flex w-[280px] flex-col gap-1">
                {MERGE_TAG_GROUPS.map((group) => (
                  <div key={group.label} className="flex flex-col gap-0.5">
                    <p className="px-2 pt-1.5 font-sans text-[10.5px] font-semibold tracking-[0.8px] text-text-3 uppercase">
                      {group.label}
                    </p>
                    {group.tags.map((entry) => (
                      <button
                        key={entry.tag}
                        type="button"
                        onClick={() =>
                          setDraft({ tag: entry.tag, fallback: "" })
                        }
                        className="flex w-full items-center justify-between gap-3 rounded-xs px-2 py-1.5 text-left hover:bg-surface-sunken"
                      >
                        <span className="text-sm text-text">{entry.label}</span>
                        <span className="font-mono text-2xs text-text-3">
                          {formatMergeTag(entry.tag)}
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
                <p className="border-t border-border px-2 pt-2 text-xs text-text-2">
                  Fields without a fallback send blank.
                </p>
              </div>
            )}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
