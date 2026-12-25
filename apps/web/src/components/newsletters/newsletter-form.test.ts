import { expect, it } from "vitest";
import { newsletterFormSchema, type NewsletterData } from "@repo/shared";
import {
  buildNewsletterInput,
  buildNewsletterUpdate,
  newsletterFormValues,
} from "./newsletter-form";

const newsletter = {
  id: "newsletter",
  name: "Weekly",
  templateId: "template",
  listId: "list",
  sendProviderId: null,
  subject: "News",
} as NewsletterData;
const values = newsletterFormValues(newsletter);

it("sends only the changed fields and clears empty ones", () => {
  expect(buildNewsletterUpdate(newsletter, values)).toBeNull();
  expect(
    buildNewsletterUpdate(newsletter, { ...values, name: "Daily", listId: "" }),
  ).toEqual({ name: "Daily", listId: null });
});

it("creates with empty optional fields as null", () => {
  const parsed = newsletterFormSchema.parse({
    ...newsletterFormValues(null),
    name: " Weekly ",
    templateId: "template",
  });
  expect(buildNewsletterInput(parsed)).toEqual({
    name: "Weekly",
    templateId: "template",
    listId: null,
    sendProviderId: null,
    subject: null,
  });
});

it("asks for a name and a template", () => {
  const result = newsletterFormSchema.safeParse(newsletterFormValues(null));
  expect(result.error?.flatten().fieldErrors).toEqual({
    name: ["Enter a newsletter name"],
    templateId: ["Choose a template"],
  });
});
