"use client";

import { useState } from "react";
import Link from "next/link";
import type { ContactData } from "@repo/shared";
import { Button, Modal, Select } from "@repo/ui/client";
import { ApiFormError } from "@/components/ui/api-form-error";
import { useSession } from "@/contexts/session-context";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  useSendProviders,
  useTestSendTemplate,
} from "@/lib/send-providers/send-provider-hooks";
import { showError, showToast } from "@/stores/toast-store";
import { useBuilder, useBuilderFlush } from "../builder-provider";
import { PreviewContactPicker } from "../preview-contact-picker";

export function TestSendModal({ onClose }: { onClose: () => void }) {
  const { user } = useSession();
  const { workspace } = useWorkspace();
  const templateId = useBuilder((s) => s.templateId);
  const flush = useBuilderFlush();
  const providersQuery = useSendProviders();
  const testSend = useTestSendTemplate(templateId);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [contact, setContact] = useState<ContactData | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const providers = providersQuery.data ?? [];
  const selectedId =
    providerId ?? providers.find((provider) => provider.isDefault)?.id;

  // The server sends the saved working copy, so pending edits go first.
  async function handleSend() {
    setIsSaving(true);
    const saved = await flush().finally(() => setIsSaving(false));
    if (!saved) {
      showError("Could not save your latest changes, so nothing was sent");
      return;
    }
    testSend.mutate(
      { sendProviderId: selectedId, contactId: contact?.id },
      {
        onSuccess: ({ sentTo }) => {
          showToast(`Test email sent to ${sentTo}`);
          onClose();
        },
      },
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
      title="Send a test email"
      description={`Goes only to you, at ${user.email}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={providers.length === 0}
            loading={isSaving || testSend.isPending}
            onClick={() => void handleSend()}
          >
            Send test
          </Button>
        </>
      }
    >
      {providersQuery.isLoading ? (
        <p role="status" className="text-sm text-text-2">
          Loading send providers...
        </p>
      ) : providersQuery.error ? (
        <ApiFormError error={providersQuery.error} />
      ) : providers.length === 0 ? (
        <p className="text-sm text-text-2">
          You need a send provider first. Add Resend, Mailchimp Transactional or
          an SMTP server in{" "}
          <Link
            href={`/${workspace.slug}/settings?tab=send-providers`}
            className="font-medium text-accent hover:text-accent-hover"
          >
            workspace settings
          </Link>
          .
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <ApiFormError error={testSend.error} />
          <Select
            label="Send with"
            value={selectedId ?? ""}
            options={providers.map((provider) => ({
              value: provider.id,
              label: provider.isDefault
                ? `${provider.name} (default)`
                : provider.name,
            }))}
            onChange={(event) => setProviderId(event.target.value)}
          />
          <div className="flex flex-col items-start gap-1.5">
            <p className="text-sm font-medium text-text">
              Fill merge tags from
            </p>
            <PreviewContactPicker
              contact={contact}
              onChange={setContact}
              placeholder="Sample contact"
              emptyOption={{
                label: "Sample contact",
                hint: "Uses made-up values",
              }}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
