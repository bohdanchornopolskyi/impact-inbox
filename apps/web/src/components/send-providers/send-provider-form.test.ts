import { describe, expect, it } from "vitest";
import type { SendProviderData } from "@repo/shared";
import {
  buildCreateInput,
  buildUpdateInput,
  sendProviderFormValues,
} from "./send-provider-form";

const sender = {
  name: "Main",
  fromName: "Acme",
  fromEmail: "news@acme.test",
  replyTo: null,
};
const smtpProvider: SendProviderData = {
  ...sender,
  id: "3f0e8f3c-6d0b-4a53-9d0e-0f4f7c1f7a11",
  workspaceId: "3f0e8f3c-6d0b-4a53-9d0e-0f4f7c1f7a12",
  type: "smtp",
  isDefault: true,
  credentialHint: "…user",
  webhookConfigured: false,
  smtp: { host: "smtp.acme.test", port: 587, secure: false },
  createdAt: new Date(),
  updatedAt: new Date(),
};
const server = { host: "smtp.acme.test", port: 587, secure: false };

describe("send provider form", () => {
  it("creates a provider and reports every missing field", () => {
    const empty = sendProviderFormValues(null);
    expect(buildCreateInput(empty)).toEqual({
      errors: {
        name: expect.any(String),
        fromName: expect.any(String),
        fromEmail: expect.any(String),
        apiKey: expect.any(String),
      },
    });
    expect(
      buildCreateInput({ ...empty, ...sender, replyTo: "", apiKey: " key " }),
    ).toEqual({
      input: { ...sender, type: "resend", credentials: { apiKey: "key" } },
    });
  });

  it("sends the webhook secret under the name each service uses", () => {
    const values = {
      ...sendProviderFormValues(null),
      ...sender,
      replyTo: "",
      apiKey: "key",
    };
    expect(
      buildCreateInput({ ...values, webhookSecret: " whsec_abc " }),
    ).toMatchObject({ input: { credentials: { webhookSecret: "whsec_abc" } } });
    expect(
      buildCreateInput({
        ...values,
        type: "mailchimp",
        webhookSecret: "hook-key",
      }),
    ).toMatchObject({ input: { credentials: { webhookKey: "hook-key" } } });
    expect(buildCreateInput({ ...values, webhookSecret: "re_key" })).toEqual({
      errors: { webhookSecret: expect.stringContaining("whsec_") },
    });
  });

  it("creates an SMTP provider with and without a sign-in", () => {
    const values = {
      ...sendProviderFormValues(null),
      ...sender,
      replyTo: "",
      type: "smtp" as const,
      host: "smtp.acme.test",
    };
    expect(buildCreateInput(values)).toEqual({
      errors: { username: expect.any(String), password: expect.any(String) },
    });
    expect(buildCreateInput({ ...values, signIn: false })).toEqual({
      input: { ...sender, type: "smtp", credentials: server },
    });
  });

  it("keeps saved secrets that are left blank", () => {
    expect(
      buildUpdateInput(sendProviderFormValues(smtpProvider), smtpProvider),
    ).toEqual({ input: { ...sender, type: "smtp", credentials: server } });
  });

  it("clears the sign-in when it is turned off", () => {
    const values = { ...sendProviderFormValues(smtpProvider), signIn: false };
    expect(buildUpdateInput(values, smtpProvider)).toMatchObject({
      input: { credentials: { username: null, password: null } },
    });
  });

  it("asks for the password again when the server changes", () => {
    const values = {
      ...sendProviderFormValues(smtpProvider),
      host: "other.test",
    };
    expect(buildUpdateInput(values, smtpProvider)).toEqual({
      errors: { password: expect.stringContaining("again") },
    });
    expect(
      buildUpdateInput({ ...values, password: "typed" }, smtpProvider),
    ).toMatchObject({
      input: { credentials: { host: "other.test", password: "typed" } },
    });
  });

  it("requires credentials the API could not read", () => {
    const unreadable = { ...smtpProvider, smtp: null, credentialHint: null };
    const values = { ...sendProviderFormValues(unreadable), signIn: true };
    expect(buildUpdateInput(values, unreadable)).toMatchObject({
      errors: { host: expect.any(String), password: expect.any(String) },
    });
  });
});
