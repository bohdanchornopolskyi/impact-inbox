"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Ellipsis } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import {
  Alert,
  Button,
  DropdownMenu,
  SaveBar,
  SaveStatus,
  SettingsContent,
  SettingsFooter,
  SettingsPane,
} from "@repo/ui/client";
import {
  campaignFormSchema,
  normalizePhysicalAddress,
  type CampaignDetailData,
  type CampaignFormValues,
} from "@repo/shared";
import { CampaignChecklist } from "@/components/campaigns/campaign-checklist";
import { CampaignDraftFields } from "@/components/campaigns/campaign-draft-fields";
import { CampaignHeader } from "@/components/campaigns/campaign-header";
import { ScheduleCampaignButton } from "@/components/campaigns/schedule-campaign-button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { useWorkspace } from "@/contexts/workspace-context";
import { addressFieldsFrom } from "@/lib/address-form";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  useCampaignAudience,
  useDeleteCampaign,
  useDuplicateCampaign,
  useFreshCampaign,
  useScheduleCampaign,
  useSendCampaign,
  useTestSendCampaign,
  useUpdateCampaign,
} from "@/lib/campaigns/campaign-hooks";
import { campaignChecklist } from "@/lib/campaigns/campaign-state";
import { useContactLists } from "@/lib/contacts/contact-hooks";
import { formSaveStatus } from "@/lib/form-save-status";
import { formatCount } from "@/lib/format-count";
import { useSendProviders } from "@/lib/send-providers/send-provider-hooks";
import { useTemplates } from "@/lib/templates/template-hooks";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes-warning";
import { showError } from "@/stores/toast-store";
import {
  areCampaignValuesEqual,
  buildCampaignUpdate,
  CAMPAIGN_FORM_ID,
  campaignFormValues,
  countDirtyCampaignFields,
  savedCampaignValues,
} from "./campaign-form";

type SendPreview = { listName: string; eligibleCount: number };

function contactCount(count: number) {
  return `${formatCount(count)} ${count === 1 ? "contact" : "contacts"}`;
}

export function CampaignDraftEditor({
  campaign,
  canEdit,
}: {
  campaign: CampaignDetailData;
  canEdit: boolean;
}) {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const templatesQuery = useTemplates();
  const listsQuery = useContactLists();
  const providersQuery = useSendProviders();
  const audienceQuery = useCampaignAudience(campaign.id, campaign.listId);

  const update = useUpdateCampaign(campaign.id);
  const send = useSendCampaign(campaign.id);
  const schedule = useScheduleCampaign(campaign.id);
  const testSend = useTestSendCampaign(campaign.id);
  const duplicate = useDuplicateCampaign();
  const remove = useDeleteCampaign();
  const readFreshCampaign = useFreshCampaign(campaign.id);

  const [isPreparing, setIsPreparing] = useState(false);
  const [sendPreview, setSendPreview] = useState<SendPreview | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const serverValues = campaignFormValues(campaign);
  const form = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: serverValues,
    values: serverValues,
    resetOptions: { keepDirtyValues: true },
  });
  const {
    control,
    handleSubmit,
    reset,
    trigger,
    getValues,
    formState: { dirtyFields, errors },
  } = form;
  const values = { ...serverValues, ...useWatch({ control }) };
  const dirtyCount = countDirtyCampaignFields(dirtyFields);
  useUnsavedChangesWarning(canEdit && dirtyCount > 0);

  const isSaving = update.isPending;
  const isBusy =
    isSaving ||
    isPreparing ||
    send.isPending ||
    schedule.isPending ||
    testSend.isPending ||
    duplicate.isPending ||
    remove.isPending;
  const isFrozen = isBusy && (isPreparing || !isSaving);

  const checklist = campaignChecklist({
    templateId: values.templateId,
    subject: values.subject,
    listId: values.listId || null,
    sendProviderId: values.sendProviderId || null,
    physicalAddress: normalizePhysicalAddress(addressFieldsFrom(values)),
    workspaceAddress: workspace.physicalAddress,
    templates: templatesQuery.data,
    providers: providersQuery.data,
    eligibleCount:
      values.listId === campaign.listId
        ? audienceQuery.data?.eligibleCount
        : undefined,
  });
  const isIncomplete = checklist.some((item) => item.status === "missing");
  const hasLoadError =
    templatesQuery.isError || listsQuery.isError || providersQuery.isError;

  async function save(): Promise<boolean> {
    let isSaved = false;

    await handleSubmit(async (submittedValues) => {
      const input = buildCampaignUpdate(campaign, submittedValues);
      const submitted = { ...getValues() };

      if (input) {
        try {
          await update.mutateAsync(input);
        } catch {
          return;
        }
      }

      reset(savedCampaignValues(submittedValues), {
        keepDirtyValues: !areCampaignValuesEqual(getValues(), submitted),
      });
      isSaved = true;
    })();

    return isSaved;
  }

  /** Freezes the form and saves it, so the action uses what is on screen. */
  async function withSavedCampaign(action: () => Promise<unknown>) {
    if (!(await trigger(undefined, { shouldFocus: true }))) {
      return;
    }

    setIsPreparing(true);
    try {
      if (await save()) {
        await action();
      }
    } catch (error) {
      showError(getApiErrorMessage(error));
    }
    setIsPreparing(false);
  }

  async function readSendPreview(): Promise<SendPreview | null> {
    const { campaign: fresh, eligibleCount } = await readFreshCampaign();
    if (fresh.status !== "draft") {
      showError("This campaign is no longer a draft.");
      return null;
    }
    if (eligibleCount === 0) {
      showError("No one on this list can receive email right now.");
      return null;
    }
    return { listName: fresh.listName ?? "the list", eligibleCount };
  }

  function openSendConfirmation() {
    return withSavedCampaign(async () => {
      setSendPreview(await readSendPreview());
    });
  }

  function scheduleSend(scheduledAt: Date) {
    return withSavedCampaign(async () => {
      if (await readSendPreview()) {
        // The mutation already shows its own error.
        await schedule
          .mutateAsync({ scheduledAt: scheduledAt.toISOString() })
          .catch(() => undefined);
      }
    });
  }

  function sendTest() {
    return withSavedCampaign(async () => testSend.mutate());
  }

  function duplicateDraft() {
    return withSavedCampaign(async () =>
      duplicate.mutate(campaign.id, {
        onSuccess: (copy) =>
          router.push(`/${workspace.slug}/campaigns/${copy.id}`),
      }),
    );
  }

  const status = formSaveStatus({
    isSaving,
    hasErrors: Object.keys(errors).length > 0,
    dirtyCount,
  });

  return (
    <div className="flex h-[calc(100dvh-var(--spacing-topbar))] flex-col">
      <SettingsPane>
        <SettingsContent>
          <CampaignHeader
            campaign={campaign}
            actions={
              canEdit ? (
                <>
                  <DropdownMenu
                    aria-label="More actions"
                    trigger={<Ellipsis className="size-4" aria-hidden />}
                    items={[
                      {
                        label: "Send test to me",
                        disabled: isBusy,
                        onSelect: () => void sendTest(),
                      },
                      {
                        label: "Duplicate",
                        disabled: isBusy,
                        onSelect: () => void duplicateDraft(),
                      },
                      {
                        label: "Delete draft",
                        destructive: true,
                        separatorBefore: true,
                        disabled: isBusy,
                        onSelect: () => setDeleteOpen(true),
                      },
                    ]}
                  />
                  <ScheduleCampaignButton
                    disabled={isIncomplete || isBusy}
                    onSchedule={scheduleSend}
                  />
                  <Button
                    variant="primary"
                    disabled={isIncomplete || isBusy}
                    onClick={() => void openSendConfirmation()}
                  >
                    Send now
                  </Button>
                </>
              ) : null
            }
          />

          {hasLoadError ? (
            <Alert
              tone="warning"
              title="Some options couldn't be loaded"
              action={{
                label: "Try again",
                onClick: () => {
                  for (const query of [
                    templatesQuery,
                    listsQuery,
                    providersQuery,
                  ]) {
                    if (query.isError) {
                      void query.refetch();
                    }
                  }
                },
              }}
            />
          ) : null}

          <CampaignChecklist items={checklist} />

          <form
            id={CAMPAIGN_FORM_ID}
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (canEdit && !isBusy) {
                void save();
              }
            }}
            onReset={(event) => {
              event.preventDefault();
              reset();
            }}
          >
            <CampaignDraftFields
              form={form}
              campaign={campaign}
              values={values}
              disabled={!canEdit || isFrozen}
              templates={templatesQuery.data}
              lists={listsQuery.data}
              providers={providersQuery.data}
              audience={audienceQuery}
            />
          </form>
        </SettingsContent>
      </SettingsPane>

      {canEdit ? (
        <SettingsFooter>
          <SaveBar
            form={CAMPAIGN_FORM_ID}
            status={<SaveStatus tone={status.tone} label={status.label} />}
            discardDisabled={isBusy || dirtyCount === 0}
            saveDisabled={isBusy || dirtyCount === 0}
          />
        </SettingsFooter>
      ) : null}

      <ConfirmModal
        open={sendPreview !== null}
        onOpenChange={(open) => {
          if (!open && !send.isPending) {
            setSendPreview(null);
          }
        }}
        title="Send this campaign now?"
        description={
          sendPreview
            ? `It goes to ${contactCount(sendPreview.eligibleCount)} on ${sendPreview.listName}. You can't stop it once it starts.`
            : undefined
        }
        confirmLabel={
          sendPreview
            ? `Send to ${contactCount(sendPreview.eligibleCount)}`
            : "Send"
        }
        isPending={send.isPending}
        onConfirm={() =>
          send.mutate(undefined, { onError: () => setSendPreview(null) })
        }
      />

      <ConfirmModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this draft?"
        description={`"${campaign.name}" will be removed. This cannot be undone.`}
        confirmLabel="Delete draft"
        variant="danger"
        isPending={remove.isPending}
        onConfirm={() =>
          remove.mutate(campaign.id, {
            onSuccess: () => router.push(`/${workspace.slug}/campaigns`),
          })
        }
      />
    </div>
  );
}
