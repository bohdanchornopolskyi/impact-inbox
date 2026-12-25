import { z } from "zod";
import { SEND_PROVIDER_TYPES } from "../../constants/campaign";
import { displayNameSchema, headerSafeString, senderEmailSchema } from "./fields";

const secretSchema = headerSafeString(1024);

export const resendCredentialsSchema = z.object({
  apiKey: secretSchema,
  webhookSecret: secretSchema.optional(),
});

export const mailchimpCredentialsSchema = z.object({
  apiKey: secretSchema,
  webhookKey: secretSchema.optional(),
});

const smtpFieldsSchema = z.object({
  host: headerSafeString(255),
  port: z.number().int().min(1).max(65535),
  secure: z.boolean(),
  username: secretSchema.optional(),
  password: secretSchema.optional(),
});

export const smtpCredentialsSchema = smtpFieldsSchema.refine(
  (value) => (value.username === undefined) === (value.password === undefined),
  { message: "Username and password must be set together", path: ["password"] },
);

const senderFieldsSchema = z.object({
  name: displayNameSchema,
  fromName: displayNameSchema,
  fromEmail: senderEmailSchema,
});

const createFieldsSchema = senderFieldsSchema.extend({
  replyTo: senderEmailSchema.nullable().optional(),
  isDefault: z.boolean().optional(),
});

export const createSendProviderSchema = z.discriminatedUnion("type", [
  createFieldsSchema.extend({
    type: z.literal("resend"),
    credentials: resendCredentialsSchema,
  }),
  createFieldsSchema.extend({
    type: z.literal("mailchimp"),
    credentials: mailchimpCredentialsSchema,
  }),
  createFieldsSchema.extend({
    type: z.literal("smtp"),
    credentials: smtpCredentialsSchema,
  }),
]);

const updateFieldsSchema = senderFieldsSchema.partial().extend({
  replyTo: senderEmailSchema.nullable().optional(),
  isDefault: z.literal(true).optional(),
});

export const updateSendProviderSchema = z
  .discriminatedUnion("type", [
    updateFieldsSchema.extend({
      type: z.literal("resend"),
      credentials: resendCredentialsSchema
        .extend({ webhookSecret: secretSchema.nullable() })
        .partial()
        .optional(),
    }),
    updateFieldsSchema.extend({
      type: z.literal("mailchimp"),
      credentials: mailchimpCredentialsSchema
        .extend({ webhookKey: secretSchema.nullable() })
        .partial()
        .optional(),
    }),
    updateFieldsSchema.extend({
      type: z.literal("smtp"),
      credentials: smtpFieldsSchema
        .extend({
          username: secretSchema.nullable(),
          password: secretSchema.nullable(),
        })
        .partial()
        .optional(),
    }),
  ])
  .refine(
    ({ type: _type, ...fields }) =>
      Object.values(fields).some((value) => value !== undefined),
    { message: "At least one field is required" },
  );

export const sendProviderSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string(),
  type: z.enum(SEND_PROVIDER_TYPES),
  fromName: z.string(),
  fromEmail: z.string(),
  replyTo: z.string().nullable(),
  isDefault: z.boolean(),
  credentialHint: z.string().nullable(),
  webhookConfigured: z.boolean(),
  smtp: smtpFieldsSchema
    .pick({ host: true, port: true, secure: true })
    .nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const testSendSchema = z
  .object({ contactId: z.string().uuid().optional() })
  .strict();

export const templateTestSendSchema = testSendSchema.extend({
  sendProviderId: z.string().uuid().optional(),
});

export const testSendResultSchema = z.object({ sentTo: z.string() });

export type ResendCredentials = z.infer<typeof resendCredentialsSchema>;
export type MailchimpCredentials = z.infer<typeof mailchimpCredentialsSchema>;
export type SmtpCredentials = z.infer<typeof smtpCredentialsSchema>;
export type CreateSendProviderInput = z.infer<typeof createSendProviderSchema>;
export type UpdateSendProviderInput = z.infer<typeof updateSendProviderSchema>;
export type SendProviderData = z.infer<typeof sendProviderSchema>;
export type TestSendInput = z.infer<typeof testSendSchema>;
export type TemplateTestSendInput = z.infer<typeof templateTestSendSchema>;
export type TestSendResultData = z.infer<typeof testSendResultSchema>;
