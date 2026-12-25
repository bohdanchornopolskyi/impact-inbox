"use client";

import { useState, type FormEvent } from "react";
import {
  SEND_PROVIDER_TYPES,
  type SendProviderData,
  type SendProviderType,
} from "@repo/shared";
import { Button, Input, Modal, Select, Switch } from "@repo/ui/client";
import { ApiFormError } from "@/components/ui/api-form-error";
import {
  useCreateSendProvider,
  useUpdateSendProvider,
} from "@/lib/send-providers/send-provider-hooks";
import { showToast } from "@/stores/toast-store";
import {
  buildCreateInput,
  buildUpdateInput,
  SEND_PROVIDER_LABELS,
  sendProviderFormValues,
  type SendProviderFormErrors,
  type SendProviderFormValues,
} from "./send-provider-form";

const FORM_ID = "send-provider-form";

type SendProviderModalProps = {
  /** Null adds a new provider. */
  provider: SendProviderData | null;
  onClose: () => void;
};

export function SendProviderModal({
  provider,
  onClose,
}: SendProviderModalProps) {
  const createProvider = useCreateSendProvider();
  const updateProvider = useUpdateSendProvider();
  const [values, setValues] = useState(() => sendProviderFormValues(provider));
  const [errors, setErrors] = useState<SendProviderFormErrors>({});
  const isPending = createProvider.isPending || updateProvider.isPending;
  const savedHint = provider?.credentialHint;

  function set(changes: Partial<SendProviderFormValues>) {
    setValues((current) => ({ ...current, ...changes }));
  }

  function field(name: keyof SendProviderFormErrors) {
    return {
      name,
      value: values[name],
      error: errors[name],
      onChange: (event: { target: { value: string } }) =>
        set({ [name]: event.target.value }),
    };
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isPending) {
      return;
    }
    const onSuccess = () => {
      showToast(provider ? "Send provider updated" : "Send provider added");
      onClose();
    };

    if (provider) {
      const result = buildUpdateInput(values, provider);
      setErrors("errors" in result ? result.errors : {});
      if ("input" in result) {
        updateProvider.mutate(
          { providerId: provider.id, input: result.input },
          { onSuccess },
        );
      }
      return;
    }

    const result = buildCreateInput(values);
    setErrors("errors" in result ? result.errors : {});
    if ("input" in result) {
      createProvider.mutate(result.input, { onSuccess });
    }
  }

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={provider ? "Edit send provider" : "Add send provider"}
      description="The service that delivers your emails."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={isPending}
          >
            {provider ? "Save" : "Add provider"}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        autoComplete="off"
        className="-mx-6 -my-5 flex max-h-[60dvh] flex-col gap-4 overflow-y-auto px-6 py-5"
        onSubmit={handleSubmit}
      >
        <ApiFormError error={createProvider.error ?? updateProvider.error} />
        <Select
          label="Service"
          value={values.type}
          disabled={Boolean(provider)}
          options={SEND_PROVIDER_TYPES.map((type) => ({
            value: type,
            label: SEND_PROVIDER_LABELS[type],
          }))}
          onChange={(event) =>
            set({ type: event.target.value as SendProviderType })
          }
        />
        <Input
          label="Name"
          hint="Only your team sees this."
          maxLength={255}
          {...field("name")}
        />
        <Input label="From name" maxLength={255} {...field("fromName")} />
        <Input
          type="email"
          label="From email"
          hint="Use an address on a domain you verified with this service."
          maxLength={255}
          {...field("fromEmail")}
        />
        <Input
          type="email"
          label="Reply-to email (optional)"
          maxLength={255}
          {...field("replyTo")}
        />
        {values.type === "smtp" ? (
          <>
            <Input
              label="Host"
              placeholder="smtp.example.com"
              spellCheck={false}
              maxLength={255}
              {...field("host")}
            />
            <Input
              type="number"
              label="Port"
              min={1}
              max={65535}
              {...field("port")}
            />
            <Select
              label="Security"
              value={values.secure ? "tls" : "starttls"}
              options={[
                { value: "starttls", label: "STARTTLS (usually port 587)" },
                { value: "tls", label: "TLS (usually port 465)" },
              ]}
              onChange={(event) =>
                set({ secure: event.target.value === "tls" })
              }
            />
            <Switch
              label="Server needs a username and password"
              checked={values.signIn}
              onCheckedChange={(signIn) => set({ signIn })}
            />
            {values.signIn ? (
              <>
                <Input
                  label="Username"
                  autoComplete="off"
                  spellCheck={false}
                  hint={
                    savedHint
                      ? `Saved: ${savedHint}. Leave empty to keep it.`
                      : undefined
                  }
                  {...field("username")}
                />
                <Input
                  type="password"
                  label="Password"
                  autoComplete="new-password"
                  hint={
                    savedHint
                      ? "A password is saved. Leave empty to keep it."
                      : undefined
                  }
                  {...field("password")}
                />
              </>
            ) : null}
          </>
        ) : (
          <Input
            type="password"
            label="API key"
            autoComplete="new-password"
            hint={
              savedHint
                ? `Saved: ${savedHint}. Leave empty to keep it.`
                : "Stored encrypted and never shown again."
            }
            {...field("apiKey")}
          />
        )}
      </form>
    </Modal>
  );
}
