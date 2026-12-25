"use client";

import { useState } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import type { SendProviderData } from "@repo/shared";
import {
  Badge,
  Button,
  DropdownMenu,
  EmptyState,
  ErrorState,
  PageHeader,
} from "@repo/ui/client";
import {
  needsCredentials,
  SEND_PROVIDER_LABELS,
} from "@/components/send-providers/send-provider-form";
import { SendProviderModal } from "@/components/send-providers/send-provider-modal";
import { ConfirmModal } from "@/components/template-builder/modals/confirm-modal";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  useDeleteSendProvider,
  useSendProviders,
  useTestSendProvider,
  useUpdateSendProvider,
} from "@/lib/send-providers/send-provider-hooks";
import { useToastMutation } from "@/lib/use-toast-mutation";
import { showToast } from "@/stores/toast-store";

function credentialSummary(provider: SendProviderData): string {
  if (needsCredentials(provider)) {
    return "Saved credentials can't be read";
  }
  if (provider.smtp) {
    return `${provider.smtp.host}:${provider.smtp.port}`;
  }
  const webhook = provider.webhookConfigured ? "set up" : "not set up";
  return `Key ${provider.credentialHint} · Webhook ${webhook}`;
}

export function WorkspaceSendProvidersSection({
  canManage,
}: {
  canManage: boolean;
}) {
  const providersQuery = useSendProviders();
  const updateProvider = useUpdateSendProvider();
  const deleteProvider = useDeleteSendProvider();
  const testProvider = useTestSendProvider();
  const [form, setForm] = useState<{
    provider: SendProviderData | null;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SendProviderData | null>(
    null,
  );

  const makeDefault = useToastMutation({
    mutationFn: ({ id, type }: SendProviderData) =>
      updateProvider.mutateAsync({
        providerId: id,
        input: { type, isDefault: true },
      }),
    successMessage: "Default send provider changed",
    errorMessage: "Could not change the default",
  });
  const remove = useToastMutation({
    mutationFn: (providerId: string) => deleteProvider.mutateAsync(providerId),
    successMessage: "Send provider deleted",
    errorMessage: "Could not delete send provider",
    onSuccess: () => setDeleteTarget(null),
  });
  const test = useToastMutation({
    mutationFn: (providerId: string) => testProvider.mutateAsync(providerId),
    errorMessage: "Could not send the test email",
    onSuccess: ({ sentTo }) => showToast(`Test email sent to ${sentTo}`),
  });

  const providers = providersQuery.data ?? [];
  const addButton = (
    <Button
      variant="primary"
      leftIcon={<Plus strokeWidth={1.5} />}
      onClick={() => setForm({ provider: null })}
    >
      Add provider
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Send providers"
        description="The services that deliver your emails. The default is used unless you pick another one."
        actions={canManage && providers.length > 0 ? addButton : null}
      />

      {providersQuery.isLoading ? (
        <p role="status" className="text-sm text-text-2">
          Loading send providers...
        </p>
      ) : providersQuery.error ? (
        <ErrorState
          title="Couldn't load send providers"
          description={getApiErrorMessage(providersQuery.error)}
          onRetry={() => void providersQuery.refetch()}
        />
      ) : providers.length === 0 ? (
        <EmptyState
          title="No send providers yet"
          description={
            canManage
              ? "Add Resend, Mailchimp Transactional or an SMTP server to send email."
              : "Ask a workspace admin to add one."
          }
          action={canManage ? addButton : undefined}
        />
      ) : (
        <ul className="overflow-hidden rounded-lg border border-border bg-surface">
          {providers.map((provider) => (
            <li
              key={provider.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="truncate text-sm font-medium text-text">
                    {provider.name}
                  </p>
                  {provider.isDefault ? (
                    <Badge tone="brand" icon={false}>
                      Default
                    </Badge>
                  ) : null}
                </div>
                <p className="truncate text-xs text-text-2">
                  {SEND_PROVIDER_LABELS[provider.type]} · {provider.fromName}{" "}
                  &lt;{provider.fromEmail}&gt;
                </p>
                <p
                  className={
                    needsCredentials(provider)
                      ? "text-xs text-danger"
                      : "truncate text-xs text-text-3"
                  }
                >
                  {credentialSummary(provider)}
                </p>
              </div>
              {canManage ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={test.isPending}
                    loading={test.isPending && test.variables === provider.id}
                    title="Sends a short email to your own address"
                    aria-label={`Send a test email with ${provider.name}`}
                    onClick={() => test.mutate(provider.id)}
                  >
                    Send test
                  </Button>
                  <DropdownMenu
                    aria-label={`Actions for ${provider.name}`}
                    trigger={
                      <MoreHorizontal className="size-4" strokeWidth={1.5} />
                    }
                    items={[
                      {
                        label: "Edit",
                        onSelect: () => setForm({ provider }),
                      },
                      {
                        label: "Make default",
                        disabled: provider.isDefault || makeDefault.isPending,
                        onSelect: () => makeDefault.mutate(provider),
                      },
                      {
                        label: "Delete",
                        destructive: true,
                        separatorBefore: true,
                        onSelect: () => setDeleteTarget(provider),
                      },
                    ]}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {form ? (
        <SendProviderModal
          provider={form.provider}
          onClose={() => setForm(null)}
        />
      ) : null}
      <ConfirmModal
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="Delete send provider?"
        description={
          deleteTarget
            ? `${deleteTarget.name} and its saved credentials will be removed. Campaigns that use it will switch to the default provider.`
            : undefined
        }
        confirmLabel="Delete provider"
        variant="danger"
        isPending={remove.isPending}
        onConfirm={() => {
          if (deleteTarget) {
            remove.mutate(deleteTarget.id);
          }
        }}
      />
    </>
  );
}
