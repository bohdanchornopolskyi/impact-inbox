import type {
  CreateSendProviderInput,
  SendProviderData,
  TemplateTestSendInput,
  TestSendResultData,
  UpdateSendProviderInput,
} from "@repo/shared";
import { apiRequest } from "@/lib/api-client";

function providersPath(workspaceId: string, suffix = ""): string {
  return `/workspaces/${workspaceId}/send-providers${suffix}`;
}

export function listSendProviders(
  token: string,
  workspaceId: string,
): Promise<SendProviderData[]> {
  return apiRequest<SendProviderData[]>(providersPath(workspaceId), { token });
}

export function createSendProvider(
  token: string,
  workspaceId: string,
  input: CreateSendProviderInput,
): Promise<SendProviderData> {
  return apiRequest<SendProviderData>(providersPath(workspaceId), {
    token,
    method: "POST",
    body: input,
  });
}

export function updateSendProvider(
  token: string,
  workspaceId: string,
  providerId: string,
  input: UpdateSendProviderInput,
): Promise<SendProviderData> {
  return apiRequest<SendProviderData>(
    providersPath(workspaceId, `/${providerId}`),
    { token, method: "PATCH", body: input },
  );
}

export function deleteSendProvider(
  token: string,
  workspaceId: string,
  providerId: string,
): Promise<{ success: true }> {
  return apiRequest<{ success: true }>(
    providersPath(workspaceId, `/${providerId}`),
    { token, method: "DELETE" },
  );
}

export function testSendProvider(
  token: string,
  workspaceId: string,
  providerId: string,
): Promise<TestSendResultData> {
  return apiRequest<TestSendResultData>(
    providersPath(workspaceId, `/${providerId}/test-send`),
    { token, method: "POST", body: {} },
  );
}

export function testSendTemplate(
  token: string,
  workspaceId: string,
  templateId: string,
  input: TemplateTestSendInput,
): Promise<TestSendResultData> {
  return apiRequest<TestSendResultData>(
    `/workspaces/${workspaceId}/templates/${templateId}/test-send`,
    { token, method: "POST", body: input },
  );
}
