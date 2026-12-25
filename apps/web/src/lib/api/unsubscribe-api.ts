import type { UnsubscribeInput, UnsubscribePreviewData } from "@repo/shared";
import { apiRequest } from "@/lib/api-client";

export function previewUnsubscribe(
  token: string,
): Promise<UnsubscribePreviewData> {
  const params = new URLSearchParams({ token });
  return apiRequest<UnsubscribePreviewData>(
    `/unsubscribe/preview?${params.toString()}`,
  );
}

export function unsubscribe(
  input: UnsubscribeInput,
): Promise<UnsubscribePreviewData> {
  return apiRequest<UnsubscribePreviewData>("/unsubscribe", {
    method: "POST",
    body: input,
  });
}
