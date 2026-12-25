// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UnsubscribePreviewData } from "@repo/shared";
import { ApiClientError } from "@/lib/api-client";
import { previewUnsubscribe, unsubscribe } from "@/lib/api/unsubscribe-api";
import { UnsubscribeView } from "./unsubscribe-view";

vi.mock("@/lib/api/unsubscribe-api");

const preview: UnsubscribePreviewData = {
  emailMasked: "ad***@example.com",
  listName: "Weekly news",
  workspaceName: "Acme",
  listUnsubscribed: false,
  globalUnsubscribed: false,
};

let root: Root;

async function settle(action: () => void) {
  await act(action);
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));
}

async function open(token = "token-1") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await settle(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(UnsubscribeView, { token }),
      ),
    ),
  );
}

const text = () => document.body.textContent;
const title = () => document.querySelector("h1");
const buttons = () => [...document.querySelectorAll("button")];
const buttonLabels = () => buttons().map((button) => button.textContent);

function press(label: string) {
  const button = buttons().find(({ textContent }) => textContent === label);
  return settle(() => button!.click());
}

describe("UnsubscribeView", () => {
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.mocked(previewUnsubscribe).mockResolvedValue(preview);
  });

  afterEach(async () => {
    await settle(() => root.unmount());
    document.body.replaceChildren();
    vi.resetAllMocks();
  });

  it("names the sender and list, and changes nothing on load", async () => {
    await open();

    expect(text()).toContain("ad***@example.com gets the Weekly news list from Acme");
    expect(buttonLabels()).toEqual(["Leave this list", "Stop all email"]);
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it("confirms leaving the list, then all email, and moves focus", async () => {
    vi.mocked(unsubscribe)
      .mockResolvedValueOnce({ ...preview, listUnsubscribed: true })
      .mockResolvedValueOnce({ ...preview, globalUnsubscribed: true });
    await open();

    await press("Leave this list");
    expect(unsubscribe).toHaveBeenLastCalledWith({ token: "token-1", list: true });
    expect(title()?.textContent).toBe("You're off this list");
    expect(document.activeElement).toBe(title());
    expect(buttonLabels()).toEqual(["Stop all email"]);

    await press("Stop all email");
    expect(unsubscribe).toHaveBeenLastCalledWith({ token: "token-1", global: true });
    expect(title()?.textContent).toBe("You're unsubscribed from all email");
    expect(document.activeElement).toBe(title());
    expect(buttonLabels()).toEqual([]);
  });

  it("offers only all email when the list was deleted", async () => {
    vi.mocked(previewUnsubscribe).mockResolvedValue({
      ...preview,
      listName: null,
      listUnsubscribed: true,
    });
    await open();

    expect(title()?.textContent).toBe("Unsubscribe");
    expect(buttonLabels()).toEqual(["Stop all email"]);
  });

  it("shows when someone already opted out of everything", async () => {
    vi.mocked(previewUnsubscribe).mockResolvedValue({
      ...preview,
      globalUnsubscribed: true,
    });
    await open();

    expect(title()?.textContent).toBe("You're unsubscribed from all email");
    expect(buttonLabels()).toEqual([]);
  });

  it("explains an invalid link", async () => {
    vi.mocked(previewUnsubscribe).mockRejectedValue(
      new ApiClientError({ code: "NOT_FOUND", message: "Invalid" }),
    );
    await open();

    expect(title()?.textContent).toBe("This link doesn't work");
  });

  it("retries after a failed load", async () => {
    vi.mocked(previewUnsubscribe).mockRejectedValueOnce(new TypeError("offline"));
    await open();
    expect(document.querySelector("[role=alert]")).not.toBeNull();

    await press("Try again");
    expect(title()?.textContent).toBe("Unsubscribe");
  });

  it("keeps the choices when the request fails", async () => {
    vi.mocked(unsubscribe).mockRejectedValue(new TypeError("offline"));
    await open();
    await press("Leave this list");

    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "We couldn't confirm that",
    );
    expect(buttonLabels()).toEqual(["Leave this list", "Stop all email"]);
  });

  it("says when the page is a sample", async () => {
    await open("test");
    expect(text()).toContain("This is a sample");
  });
});
