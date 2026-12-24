"use client";

import { RICHTEXT_HEADING_TAGS, type RichtextHeadingTag } from "../canvas/canvas-bridge";
import {
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  Underline,
} from "lucide-react";
import { useEffect, useState, type ComponentProps } from "react";
import { normalizeLinkHref } from "@repo/shared";
import { BasePopover, Button, Input, InspectorRow } from "@repo/ui/client";
import { useBuilder } from "../builder-provider";
import { useRichtextCanvasEdit } from "../canvas/richtext-canvas-edit-context";
import { INVALID_LINK_MESSAGE, SelectField } from "./fields";

const HEADING_OPTIONS = RICHTEXT_HEADING_TAGS.map((tag) => ({
  value: tag,
  label:
    tag === "p"
      ? "Paragraph"
      : `Heading ${tag.slice(1)}`,
}));

function FormatButton({
  active = false,
  label,
  onMouseDown,
  children,
  ...props
}: Omit<ComponentProps<"button">, "className"> & {
  active?: boolean;
  label: string;
}) {
  return (
    <button
      {...props}
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(event) => {
        event.preventDefault();
        onMouseDown?.(event);
      }}
      className={`inline-flex size-8 items-center justify-center rounded-sm border border-border-strong bg-surface text-text-2 transition-[background-color,border-color,color] duration-150 hover:bg-bg disabled:cursor-not-allowed disabled:text-text-3 ${
        active ? "border-accent bg-accent-soft text-accent" : ""
      }`}
    >
      {children}
    </button>
  );
}

function LinkForm({
  initialHref,
  onApply,
}: {
  initialHref: string;
  onApply: (url: string) => void;
}) {
  // Held in state: if Remove unmounts while focused, the popover takes focus back from the canvas.
  const [href] = useState(initialHref);
  const [isInvalid, setIsInvalid] = useState(false);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const raw = String(data.get("url") ?? "").trim();
        const next = raw && normalizeLinkHref(raw);
        if (next === null) {
          setIsInvalid(true);
          return;
        }
        onApply(next);
      }}
    >
      <Input
        name="url"
        label="Link URL"
        placeholder="https://example.com"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        defaultValue={href}
        error={isInvalid ? INVALID_LINK_MESSAGE : undefined}
        onChange={() => setIsInvalid(false)}
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="mt-3 flex justify-end gap-1.5">
        {href ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onApply("")}
          >
            Remove
          </Button>
        ) : null}
        <Button type="submit" variant="primary" size="sm">
          Apply
        </Button>
      </div>
    </form>
  );
}

function LinkButton({
  blockId,
  canEdit,
}: {
  blockId: string;
  canEdit: boolean;
}) {
  const { linkField, openLinkField, closeLinkField, setLink, commitEdit } =
    useRichtextCanvasEdit();

  return (
    <BasePopover.Root
      open={linkField?.blockId === blockId}
      onOpenChange={(open, details) => {
        if (open) {
          details.cancel();
          openLinkField(blockId);
          return;
        }
        if (
          details.reason === "outside-press" ||
          details.reason === "focus-out"
        ) {
          commitEdit();
          return;
        }
        closeLinkField();
      }}
    >
      <BasePopover.Trigger
        disabled={!canEdit}
        render={
          <FormatButton label="Link">
            <Link2 className="size-3.5" strokeWidth={2} />
          </FormatButton>
        }
      />
      <BasePopover.Portal>
        <BasePopover.Positioner align="end" sideOffset={6} className="z-50">
          {/* Returning focus to the trigger would blur the canvas and end the edit. */}
          <BasePopover.Popup
            finalFocus={false}
            className="w-64 rounded-md border border-border bg-surface p-3 shadow-md outline-none"
          >
            <LinkForm
              initialHref={linkField?.href ?? ""}
              onApply={(url) => setLink(blockId, url)}
            />
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function RichtextFormatFields({
  blockId,
  canEdit,
}: {
  blockId: string;
  canEdit: boolean;
}) {
  const selectedBlockId = useBuilder((s) => s.selectedBlockId);
  const {
    formatState,
    toggleBold,
    toggleItalic,
    toggleUnderline,
    insertBulletList,
    insertNumberedList,
    setHeading,
  } = useRichtextCanvasEdit();

  const isSelected = selectedBlockId === blockId;
  const showFormatState = isSelected;

  const [pendingHeading, setPendingHeading] =
    useState<RichtextHeadingTag | null>(null);

  useEffect(() => {
    setPendingHeading(null);
  }, [blockId]);

  useEffect(() => {
    if (pendingHeading && formatState.heading === pendingHeading) {
      setPendingHeading(null);
    }
  }, [formatState.heading, pendingHeading]);

  const headingValue = showFormatState
    ? (pendingHeading ?? formatState.heading)
    : "p";

  return (
    <>
      <InspectorRow label="Format">
        <div className="flex flex-wrap gap-1.5">
          <FormatButton
            active={showFormatState && formatState.bold}
            disabled={!canEdit}
            label="Bold"
            onClick={() => toggleBold(blockId)}
          >
            <Bold className="size-3.5" strokeWidth={2} />
          </FormatButton>
          <FormatButton
            active={showFormatState && formatState.italic}
            disabled={!canEdit}
            label="Italic"
            onClick={() => toggleItalic(blockId)}
          >
            <Italic className="size-3.5" strokeWidth={2} />
          </FormatButton>
          <FormatButton
            active={showFormatState && formatState.underline}
            disabled={!canEdit}
            label="Underline"
            onClick={() => toggleUnderline(blockId)}
          >
            <Underline className="size-3.5" strokeWidth={2} />
          </FormatButton>
          <LinkButton blockId={blockId} canEdit={canEdit} />
          <FormatButton
            disabled={!canEdit}
            label="Bullet list"
            onClick={() => insertBulletList(blockId)}
          >
            <List className="size-3.5" strokeWidth={2} />
          </FormatButton>
          <FormatButton
            disabled={!canEdit}
            label="Numbered list"
            onClick={() => insertNumberedList(blockId)}
          >
            <ListOrdered className="size-3.5" strokeWidth={2} />
          </FormatButton>
        </div>
      </InspectorRow>
      <SelectField
        label="Style"
        value={headingValue}
        disabled={!canEdit}
        onChange={(value) => {
          const tag = value as RichtextHeadingTag;
          setPendingHeading(tag);
          setHeading(blockId, tag);
        }}
        options={HEADING_OPTIONS}
      />
    </>
  );
}
