// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const organization = { id: "org", planTier: "tier" as string | null };
vi.mock("@/contexts/session-context", () => ({
  useSession: () => ({ token: "token", organizations: [organization] }),
}));
const workspace = {
  id: "workspace",
  slug: "acme",
  role: "owner",
  organizationId: "org",
};
vi.mock("@/contexts/workspace-context", () => ({
  useWorkspace: () => ({ workspace }),
}));

import { NewsletterDetailView } from "./newsletter-detail-view";

let requests: string[];
let templates: { id: string; name: string }[];
let root: Root;

function respond(url: URL, method: string) {
  if (url.pathname.endsWith("/templates")) return templates;
  if (url.pathname.endsWith("/campaigns")) {
    return url.searchParams.get("newsletterId") === "newsletter"
      ? [{ id: "old", name: "First edition", status: "sent" }]
      : [];
  }
  if (method === "POST") return { id: "edition" };
  return {
    id: "newsletter",
    name: "Weekly",
    templateId: "template",
    templateName: "Digest",
  };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  requests = [];
  templates = [{ id: "template", name: "Digest" }];
  workspace.role = "owner";
  organization.planTier = "tier";
  push.mockClear();
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? "GET";
    if (method !== "GET") {
      requests.push(`${method} ${url.pathname.split("/workspace/")[1]}`);
    }
    return Response.json({ data: respond(url, method) });
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

async function mount() {
  const container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(NewsletterDetailView, { newsletterId: "newsletter" }),
      ),
    );
  });
  await settle();
}

function button(label: string) {
  return [...document.querySelectorAll("button")].find(
    (item) => item.textContent === label,
  );
}

it("creates an edition and opens the draft", async () => {
  await mount();
  expect(document.body.textContent).toContain("First edition");
  expect(document.body.textContent).not.toContain("The template is archived");

  await act(async () => button("New edition")?.click());
  await settle();
  expect(requests).toEqual(["POST newsletters/newsletter/editions"]);
  expect(push).toHaveBeenCalledWith("/acme/campaigns/edition");
});

it("warns when the template is archived", async () => {
  templates = [];
  await mount();
  expect(document.body.textContent).toContain("The template is archived");
});

it.each([
  ["members", () => (workspace.role = "member")],
  ["a locked organization", () => (organization.planTier = null)],
])("is read-only for %s", async (_who, arrange) => {
  arrange();
  await mount();
  expect(document.body.textContent).toContain("First edition");
  expect(document.querySelectorAll("button")).toHaveLength(0);
});
