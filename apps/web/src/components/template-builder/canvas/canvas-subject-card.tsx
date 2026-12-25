"use client";

import { useRef, type ReactNode } from "react";
import { format } from "date-fns";
import { Braces, Inbox, Mail, TextCursorInput } from "lucide-react";
import { Button, cn } from "@repo/ui/client";
import { useBuilder } from "../builder-provider";
import { MergeTagPicker } from "@/components/ui/merge-tag-picker";

const SUBJECT_LIMIT = 60;
const PREHEADER_LIMIT = 90;

function CardRow({
  icon,
  label,
  className,
  children,
}: {
  icon: ReactNode;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex h-10 items-center gap-2.5 px-3.5 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-text-3",
        className,
      )}
    >
      {icon}
      <span className="w-[66px] shrink-0 text-xs font-semibold text-text-2">
        {label}
      </span>
      {children}
    </div>
  );
}

function CharCount({ length, limit }: { length: number; limit: number }) {
  return (
    <span
      className={cn(
        "shrink-0 text-[11.5px] font-medium tabular-nums text-text-2",
        length > limit && "text-warning-700",
      )}
    >
      {length} / {limit}
    </span>
  );
}

function EditableRow({
  icon,
  label,
  value,
  placeholder,
  limit,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  placeholder: string;
  limit: number;
  onChange: (value: string) => void;
}) {
  const canEdit = useBuilder((s) => s.canEdit);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-center border-b border-border">
      <label className="block min-w-0 flex-1">
        <CardRow icon={icon} label={label}>
          <input
            ref={inputRef}
            value={value}
            disabled={!canEdit}
            placeholder={placeholder}
            className="-mx-1.5 h-7 min-w-0 flex-1 rounded-sm bg-transparent px-1.5 text-sm text-text outline-none transition-[background-color] duration-150 ease-out placeholder:text-text-3 hover:bg-bg focus:bg-bg disabled:bg-transparent disabled:text-text-3"
            onChange={(event) => onChange(event.target.value)}
          />
          <CharCount length={value.length} limit={limit} />
        </CardRow>
      </label>
      {canEdit ? (
        <MergeTagPicker
          inputRef={inputRef}
          onInsert={onChange}
          trigger={
            <Button
              icon
              size="sm"
              variant="ghost"
              className="mr-1.5 shrink-0"
              aria-label={`Insert merge tag in ${label.toLowerCase()}`}
              title="Insert merge tag"
            >
              <Braces />
            </Button>
          }
        />
      ) : null}
    </div>
  );
}

export function CanvasSubjectCard({ width }: { width: number }) {
  const settings = useBuilder((s) => s.content.settings);
  const updateSettings = useBuilder((s) => s.updateSettings);
  const subject = settings.subject ?? "";
  const preheader = settings.preheader ?? "";

  return (
    <div
      className="overflow-hidden rounded-md border border-border bg-surface"
      style={{ width }}
    >
      <EditableRow
        icon={<Mail strokeWidth={1.5} />}
        label="Subject"
        value={subject}
        placeholder="Email subject"
        limit={SUBJECT_LIMIT}
        onChange={(value) => updateSettings({ subject: value })}
      />
      <EditableRow
        icon={<TextCursorInput strokeWidth={1.5} />}
        label="Preheader"
        value={preheader}
        placeholder="Preview text"
        limit={PREHEADER_LIMIT}
        onChange={(value) => updateSettings({ preheader: value })}
      />
      <CardRow
        icon={<Inbox strokeWidth={1.5} />}
        label="Inbox"
        className="bg-bg"
      >
        <p className="min-w-0 flex-1 truncate text-sm">
          <span className="font-semibold text-text">
            {settings.fromName || "Sender"}
          </span>
          <span className="ml-1.5 font-medium text-text">
            {subject || "No subject"}
          </span>
          {preheader ? (
            <span className="ml-1.5 text-text-3">{preheader}</span>
          ) : null}
        </p>
        <span className="shrink-0 text-[11.5px] font-medium text-text-2">
          {format(new Date(), "h:mm a")}
        </span>
      </CardRow>
    </div>
  );
}
