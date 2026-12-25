"use client";

import { useState } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import {
  Button,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  type SelectOption,
} from "@repo/ui/client";
import {
  formatPhysicalAddress,
  type CampaignDetailData,
  type CampaignFormValues,
  type ContactListData,
  type SendProviderData,
  type TemplateData,
} from "@repo/shared";
import { TemplatePreviewModal } from "@/components/campaigns/template-preview-modal";
import { MergeTagInput } from "@/components/template-builder/inspector/merge-tag-input";
import { TemplateThumbnail } from "@/components/template-builder/template-thumbnail";
import { ADDRESS_ROWS } from "@/components/workspace/workspace-general-section";
import { useWorkspace } from "@/contexts/workspace-context";

type CampaignDraftFieldsProps = {
  form: UseFormReturn<CampaignFormValues>;
  campaign: CampaignDetailData;
  values: CampaignFormValues;
  disabled: boolean;
  templates: TemplateData[] | undefined;
  lists: ContactListData[] | undefined;
  providers: SendProviderData[] | undefined;
  audience: { data?: { eligibleCount: number }; isError: boolean };
};

export function toOptions(
  items: { id: string; name: string }[] = [],
): SelectOption[] {
  return items.map((item) => ({ value: item.id, label: item.name }));
}

/** Keeps the selected value visible when it isn't among the loaded options. */
export function withSelected(
  options: SelectOption[],
  value: string,
  label: string,
) {
  return !value || options.some((option) => option.value === value)
    ? options
    : [{ value, label }, ...options];
}

function audienceHint({
  campaign,
  values,
  lists,
  audience,
}: Pick<
  CampaignDraftFieldsProps,
  "campaign" | "values" | "lists" | "audience"
>) {
  if (!values.listId) {
    return undefined;
  }
  if (values.listId !== campaign.listId) {
    return "Save to see how many people can receive this.";
  }
  if (audience.data) {
    const count = audience.data.eligibleCount.toLocaleString("en-US");
    const list = lists?.find((item) => item.id === values.listId);
    return list
      ? `${count} of ${list.memberCount.toLocaleString("en-US")} members can receive this.`
      : `${count} can receive this.`;
  }
  return audience.isError
    ? "We couldn't count who can receive this."
    : "Counting who can receive this…";
}

export function CampaignDraftFields({
  form,
  campaign,
  values,
  disabled,
  templates,
  lists,
  providers,
  audience,
}: CampaignDraftFieldsProps) {
  const { workspace } = useWorkspace();
  const [previewOpen, setPreviewOpen] = useState(false);
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = form;

  const template = templates?.find((item) => item.id === values.templateId);
  const templateName = template?.name ?? campaign.templateName;
  const defaultProvider = providers?.find((item) => item.isDefault);
  const provider = values.sendProviderId
    ? providers?.find((item) => item.id === values.sendProviderId)
    : defaultProvider;
  const workspaceAddress = formatPhysicalAddress(
    workspace.physicalAddress,
  ).replaceAll("\n", ", ");

  function renderSelect(
    name: "templateId" | "listId" | "sendProviderId",
    props: {
      label: string;
      options: SelectOption[];
      placeholder?: string;
      hint?: string;
    },
  ) {
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            {...props}
            name={field.name}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors[name]?.message}
            disabled={disabled}
          />
        )}
      />
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Content</CardTitle>
        </CardHeader>
        <CardBody>
          <Input
            label="Campaign name"
            error={errors.name?.message}
            {...register("name")}
            disabled={disabled}
          />
          {renderSelect("templateId", {
            label: "Template",
            options: withSelected(
              toOptions(templates),
              values.templateId,
              templates ? `${templateName} (archived)` : templateName,
            ),
          })}
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-56">
              <TemplateThumbnail
                listPreviewHtml={template?.listPreviewHtml ?? null}
              />
            </div>
            <Button variant="secondary" onClick={() => setPreviewOpen(true)}>
              Preview template
            </Button>
          </div>
          <MergeTagInput
            label="Subject (optional)"
            hint="Leave empty to use the template's subject."
            placeholder={template?.content.settings.subject}
            error={errors.subject?.message}
            {...register("subject")}
            onInsert={(value) =>
              setValue("subject", value, {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
            disabled={disabled}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audience</CardTitle>
          <CardDescription>
            Only subscribed contacts who haven&apos;t opted out receive it.
          </CardDescription>
        </CardHeader>
        <CardBody>
          {renderSelect("listId", {
            label: "Contact list",
            placeholder: "Choose a list",
            options: withSelected(
              toOptions(lists),
              values.listId,
              campaign.listName ?? "Selected list",
            ),
            hint: audienceHint({ campaign, values, lists, audience }),
          })}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sender</CardTitle>
          <CardDescription>
            Leave a field empty to use the send provider&apos;s value.
          </CardDescription>
        </CardHeader>
        <CardBody>
          {renderSelect("sendProviderId", {
            label: "Send provider",
            options: withSelected(
              [
                {
                  value: "",
                  label: defaultProvider
                    ? `Workspace default (${defaultProvider.name})`
                    : "Workspace default",
                },
                ...toOptions(providers),
              ],
              values.sendProviderId,
              campaign.sendProviderName ?? "Selected provider",
            ),
          })}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="From name (optional)"
              placeholder={provider?.fromName}
              error={errors.fromName?.message}
              {...register("fromName")}
              disabled={disabled}
            />
            <Input
              label="From email (optional)"
              type="email"
              placeholder={provider?.fromEmail}
              error={errors.fromEmail?.message}
              {...register("fromEmail")}
              disabled={disabled}
            />
          </div>
          <Input
            label="Reply-to email (optional)"
            type="email"
            placeholder={provider?.replyTo ?? undefined}
            error={errors.replyTo?.message}
            {...register("replyTo")}
            disabled={disabled}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Postal address (optional)</CardTitle>
          <CardDescription>
            {workspaceAddress
              ? `Leave empty to use the workspace address: ${workspaceAddress}.`
              : "The workspace has no postal address yet. Add one here or in settings."}
          </CardDescription>
        </CardHeader>
        <CardBody>
          {ADDRESS_ROWS.map((row) => (
            <div
              key={row[0]!.key}
              className={row.length > 1 ? "grid gap-4 sm:grid-cols-2" : undefined}
            >
              {row.map((field) => (
                <Input
                  key={field.key}
                  label={field.label}
                  error={errors[field.key]?.message}
                  {...register(field.key)}
                  disabled={disabled}
                />
              ))}
            </div>
          ))}
        </CardBody>
      </Card>

      {previewOpen ? (
        <TemplatePreviewModal
          templateId={values.templateId}
          templateName={templateName}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </>
  );
}
