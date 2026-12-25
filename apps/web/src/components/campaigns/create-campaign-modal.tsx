"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Modal, Select } from "@repo/ui/client";
import { TemplateRequiredNotice } from "@/components/campaigns/template-required-notice";
import { useWorkspace } from "@/contexts/workspace-context";
import { useCreateCampaign } from "@/lib/campaigns/campaign-hooks";
import { toOptions } from "@/lib/select-options";
import { useTemplates } from "@/lib/templates/template-hooks";

const FORM_ID = "create-campaign-form";

export function CreateCampaignModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const templatesQuery = useTemplates();
  const create = useCreateCampaign();
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const templates = templatesQuery.data ?? [];
  const hasNoTemplates = templatesQuery.isSuccess && templates.length === 0;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!name.trim() || !templateId) {
      return;
    }

    create.mutate(
      { name: name.trim(), templateId },
      {
        onSuccess: (campaign) => {
          router.push(`/${workspace.slug}/campaigns/${campaign.id}`);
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
      title="New campaign"
      description="You can change everything before you send."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={create.isPending}
            disabled={hasNoTemplates}
          >
            Create campaign
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-5"
      >
        <Input
          label="Campaign name"
          value={name}
          maxLength={255}
          error={submitted && !name.trim() ? "Enter a campaign name" : undefined}
          onChange={(event) => setName(event.target.value)}
          placeholder="Spring sale"
          autoFocus
        />
        {hasNoTemplates ? (
          <TemplateRequiredNotice />
        ) : (
          <Select
            label="Template"
            value={templateId}
            placeholder={
              templatesQuery.isLoading ? "Loading templates" : "Choose a template"
            }
            options={toOptions(templates)}
            error={
              templatesQuery.isError
                ? "Could not load templates. Close this and try again."
                : submitted && !templateId
                  ? "Choose a template"
                  : undefined
            }
            onChange={(event) => setTemplateId(event.target.value)}
          />
        )}
      </form>
    </Modal>
  );
}
