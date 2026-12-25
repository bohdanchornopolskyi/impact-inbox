"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  Button,
  Input,
  Modal,
  Select,
  type SelectOption,
} from "@repo/ui/client";
import {
  newsletterFormSchema,
  type NewsletterData,
  type NewsletterFormValues,
} from "@repo/shared";
import {
  toOptions,
  withSelected,
} from "@/components/campaigns/campaign-draft-fields";
import { MergeTagInput } from "@/components/template-builder/inspector/merge-tag-input";
import { useWorkspace } from "@/contexts/workspace-context";
import { useContactLists } from "@/lib/contacts/contact-hooks";
import {
  useCreateNewsletter,
  useUpdateNewsletter,
} from "@/lib/newsletters/newsletter-hooks";
import { useSendProviders } from "@/lib/send-providers/send-provider-hooks";
import { useTemplates } from "@/lib/templates/template-hooks";
import {
  buildNewsletterInput,
  buildNewsletterUpdate,
  newsletterFormValues,
} from "./newsletter-form";

const FORM_ID = "newsletter-form";

type NewsletterModalProps = {
  /** Null creates a new newsletter and opens it. */
  newsletter: NewsletterData | null;
  onClose: () => void;
};

export function NewsletterModal({ newsletter, onClose }: NewsletterModalProps) {
  // Compare with what the form opened with, so a refetch can't mark untouched fields as changed.
  const [initial] = useState(newsletter);
  const router = useRouter();
  const { workspace } = useWorkspace();
  const templatesQuery = useTemplates();
  const listsQuery = useContactLists();
  const providersQuery = useSendProviders();
  const create = useCreateNewsletter();
  const update = useUpdateNewsletter();
  const {
    control,
    register,
    setValue,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<NewsletterFormValues>({
    resolver: zodResolver(newsletterFormSchema),
    defaultValues: newsletterFormValues(initial),
  });

  const isPending = create.isPending || update.isPending;
  const hasNoTemplates =
    !initial && templatesQuery.isSuccess && templatesQuery.data.length === 0;
  const template = templatesQuery.data?.find(
    (item) => item.id === watch("templateId"),
  );
  const defaultProvider = providersQuery.data?.find((item) => item.isDefault);

  function save(values: NewsletterFormValues) {
    if (isPending) {
      return;
    }
    if (!initial) {
      create.mutate(buildNewsletterInput(values), {
        onSuccess: ({ id }) =>
          router.push(`/${workspace.slug}/campaigns/newsletters/${id}`),
      });
      return;
    }
    const input = buildNewsletterUpdate(initial, values);
    if (input) {
      update.mutate(
        { newsletterId: initial.id, input },
        { onSuccess: onClose },
      );
    } else {
      onClose();
    }
  }

  function renderSelect(
    name: "templateId" | "listId" | "sendProviderId",
    props: { label: string; options: SelectOption[]; placeholder?: string },
    loadError: string | false,
  ) {
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            {...props}
            {...field}
            error={errors[name]?.message ?? (loadError || undefined)}
          />
        )}
      />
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
      title={initial ? "Edit newsletter" : "New newsletter"}
      description={
        initial
          ? "Changes apply to new editions only."
          : "Each edition starts as a draft campaign with these settings."
      }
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
            disabled={hasNoTemplates}
          >
            {initial ? "Save" : "Create newsletter"}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="-mx-6 -my-5 flex max-h-[60dvh] flex-col gap-5 overflow-y-auto px-6 py-5"
      >
        <Input
          label="Newsletter name"
          placeholder="Weekly digest"
          error={errors.name?.message}
          autoFocus
          {...register("name")}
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
          renderSelect(
            "templateId",
            {
              label: "Template",
              placeholder: templatesQuery.isLoading
                ? "Loading templates"
                : "Choose a template",
              options: withSelected(
                toOptions(templatesQuery.data),
                initial?.templateId ?? "",
                templatesQuery.data
                  ? `${initial?.templateName} (archived)`
                  : (initial?.templateName ?? ""),
              ),
            },
            templatesQuery.isError && "Could not load templates.",
          )
        )}
        {renderSelect(
          "listId",
          {
            label: "Contact list (optional)",
            options: withSelected(
              [{ value: "", label: "No list" }, ...toOptions(listsQuery.data)],
              initial?.listId ?? "",
              initial?.listName ?? "Selected list",
            ),
          },
          listsQuery.isError && "Could not load lists.",
        )}
        {renderSelect(
          "sendProviderId",
          {
            label: "Send provider",
            options: withSelected(
              [
                {
                  value: "",
                  label: defaultProvider
                    ? `Workspace default (${defaultProvider.name})`
                    : "Workspace default",
                },
                ...toOptions(providersQuery.data),
              ],
              initial?.sendProviderId ?? "",
              initial?.sendProviderName ?? "Selected provider",
            ),
          },
          providersQuery.isError && "Could not load send providers.",
        )}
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
        />
      </form>
    </Modal>
  );
}
