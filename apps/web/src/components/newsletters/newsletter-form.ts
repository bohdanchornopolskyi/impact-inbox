import type {
  CreateNewsletterInput,
  NewsletterData,
  NewsletterFormValues,
  UpdateNewsletterInput,
} from "@repo/shared";

export function newsletterFormValues(
  newsletter: NewsletterData | null,
): NewsletterFormValues {
  return {
    name: newsletter?.name ?? "",
    templateId: newsletter?.templateId ?? "",
    listId: newsletter?.listId ?? "",
    sendProviderId: newsletter?.sendProviderId ?? "",
    subject: newsletter?.subject ?? "",
  };
}

export function buildNewsletterInput(
  values: NewsletterFormValues,
): CreateNewsletterInput {
  return {
    name: values.name,
    templateId: values.templateId,
    listId: values.listId || null,
    sendProviderId: values.sendProviderId || null,
    subject: values.subject || null,
  };
}

/** Only the changed fields: the API refuses an archived template even when it is unchanged. */
export function buildNewsletterUpdate(
  newsletter: NewsletterData,
  values: NewsletterFormValues,
): UpdateNewsletterInput | null {
  const changed = Object.entries(buildNewsletterInput(values)).filter(
    ([key, value]) => value !== newsletter[key as keyof NewsletterData],
  );
  return changed.length > 0 ? Object.fromEntries(changed) : null;
}
