import type {
  CampaignDetailData,
  CreateNewsletterInput,
  NewsletterData,
  UpdateNewsletterInput,
} from "@repo/shared";
import { apiRequest } from "@/lib/api-client";

function newslettersPath(workspaceId: string, suffix = ""): string {
  return `/workspaces/${workspaceId}/newsletters${suffix}`;
}

export function listNewsletters(
  token: string,
  workspaceId: string,
): Promise<NewsletterData[]> {
  return apiRequest<NewsletterData[]>(newslettersPath(workspaceId), { token });
}

export function getNewsletter(
  token: string,
  workspaceId: string,
  newsletterId: string,
): Promise<NewsletterData> {
  return apiRequest<NewsletterData>(
    newslettersPath(workspaceId, `/${newsletterId}`),
    { token },
  );
}

export function createNewsletter(
  token: string,
  workspaceId: string,
  input: CreateNewsletterInput,
): Promise<NewsletterData> {
  return apiRequest<NewsletterData>(newslettersPath(workspaceId), {
    token,
    method: "POST",
    body: input,
  });
}

export function updateNewsletter(
  token: string,
  workspaceId: string,
  newsletterId: string,
  input: UpdateNewsletterInput,
): Promise<NewsletterData> {
  return apiRequest<NewsletterData>(
    newslettersPath(workspaceId, `/${newsletterId}`),
    { token, method: "PATCH", body: input },
  );
}

export function deleteNewsletter(
  token: string,
  workspaceId: string,
  newsletterId: string,
): Promise<unknown> {
  return apiRequest<unknown>(newslettersPath(workspaceId, `/${newsletterId}`), {
    token,
    method: "DELETE",
  });
}

export function createEdition(
  token: string,
  workspaceId: string,
  newsletterId: string,
): Promise<CampaignDetailData> {
  return apiRequest<CampaignDetailData>(
    newslettersPath(workspaceId, `/${newsletterId}/editions`),
    { token, method: "POST" },
  );
}
