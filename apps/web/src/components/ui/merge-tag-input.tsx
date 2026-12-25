"use client";

import { useRef, type RefCallback } from "react";
import { Button, Input, type InputProps } from "@repo/ui/client";
import { MergeTagPicker } from "./merge-tag-picker";

/** Text field with a merge-tag picker next to its label. */
export function MergeTagInput({
  ref,
  onInsert,
  ...props
}: Omit<InputProps, "ref" | "labelAction"> & {
  ref: RefCallback<HTMLInputElement>;
  onInsert: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Input
      {...props}
      ref={(node) => {
        inputRef.current = node;
        ref(node);
      }}
      labelAction={
        <MergeTagPicker
          inputRef={inputRef}
          onInsert={onInsert}
          trigger={
            <Button variant="link" disabled={props.disabled}>
              Merge tags
            </Button>
          }
        />
      }
    />
  );
}
