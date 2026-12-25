"use client";

import type { ReactNode } from "react";
import { Button, Modal } from "@repo/ui/client";

type FormModalProps = {
  open?: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  className?: string;
  /** The id of the form in `children`, which the submit button belongs to. */
  formId: string;
  submitLabel: string;
  /** Disables the submit button and shows a spinner in it. */
  isPending?: boolean;
  submitDisabled?: boolean;
  children: ReactNode;
};

export function FormModal({
  open = true,
  onClose,
  title,
  description,
  className,
  formId,
  submitLabel,
  isPending,
  submitDisabled,
  children,
}: FormModalProps) {
  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onClose();
        }
      }}
      title={title}
      description={description}
      className={className}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={isPending}
            disabled={submitDisabled}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
