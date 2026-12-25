"use client";

import { useState } from "react";
import { Button, Input, Modal, Select } from "@repo/ui/client";
import type { ImportPreviewResponseData } from "@repo/shared";
import {
  useContactImportJob,
  useExecuteContactImport,
  usePreviewContactImport,
} from "@/lib/contacts/contact-hooks";

const SHOWN_ERRORS = 5;

type ImportWizardModalProps = {
  listId: string;
  onClose: () => void;
};

export function ImportWizardModal({ listId, onClose }: ImportWizardModalProps) {
  const previewImport = usePreviewContactImport(listId);
  const executeImport = useExecuteContactImport();
  const [emailColumn, setEmailColumn] = useState("");
  const preview = previewImport.data;
  const importId = executeImport.data?.id ?? null;
  const job = useContactImportJob(importId).data ?? executeImport.data;

  function startImport({
    importId,
    suggestedMapping,
  }: ImportPreviewResponseData) {
    executeImport.mutate({
      importId,
      input: { columnMapping: { ...suggestedMapping, email: emailColumn } },
    });
  }

  function renderStep() {
    if (!preview) {
      return (
        <Input
          label="CSV file"
          type="file"
          accept=".csv,text/csv"
          hint="It needs a header row and an email column."
          disabled={previewImport.isPending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              previewImport.mutate(file, {
                onSuccess: ({ suggestedMapping }) =>
                  setEmailColumn(suggestedMapping.email),
              });
            }
          }}
        />
      );
    }

    if (!job) {
      return (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-2">Rows found: {preview.rowCount}</p>
          <Select
            label="Email column"
            value={emailColumn}
            options={preview.headers.map((header) => ({
              value: header,
              label: header,
            }))}
            onChange={(event) => setEmailColumn(event.target.value)}
          />
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-2 text-sm text-text-2">
        <p role="status">
          {job.status === "completed"
            ? "Import finished."
            : job.status === "failed"
              ? "Import failed."
              : "Importing. You can close this window, the import keeps running."}
        </p>
        <p>
          Imported {job.processedCount} of {preview.rowCount} rows.
        </p>
        {job.errors.length > 0 ? (
          <ul className="flex flex-col gap-1 wrap-anywhere text-danger">
            {job.errors.slice(0, SHOWN_ERRORS).map((error, index) => (
              <li key={index}>
                {error.row > 0 ? `Row ${error.row}: ` : ""}
                {error.message}
              </li>
            ))}
            {job.errors.length > SHOWN_ERRORS ? (
              <li>And {job.errors.length - SHOWN_ERRORS} more.</li>
            ) : null}
          </ul>
        ) : null}
      </div>
    );
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title="Import CSV"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {job ? "Close" : "Cancel"}
          </Button>
          {preview && !job ? (
            <Button
              variant="primary"
              loading={executeImport.isPending}
              onClick={() => startImport(preview)}
            >
              Import
            </Button>
          ) : null}
        </>
      }
    >
      {renderStep()}
    </Modal>
  );
}
