"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Modal, Select } from "@repo/ui/client";
import { useWorkspace } from "@/contexts/workspace-context";
import { useCreateCampaign } from "@/lib/campaigns/campaign-hooks";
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
          <p className="text-sm text-text-2">
            You need a template first.{" "}
            <Link
              href={`/${workspace.slug}/templates`}
              className="font-medium text-text underline underline-offset-4"
            >
              Create a template
            </Link>
          </p>
        ) : (
          <Select
            label="Template"
            value={templateId}
            placeholder={
              templatesQuery.isLoading ? "Loading templates" : "Choose a template"
            }
            options={templates.map((template) => ({
              value: template.id,
              label: template.name,
            }))}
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
