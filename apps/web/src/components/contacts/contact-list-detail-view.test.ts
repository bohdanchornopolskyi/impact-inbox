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

import { ContactListDetailView } from "./contact-list-detail-view";

type Member = { id: string; contactId: string; email: string; status: string };

let members: Member[];
let failing: { status: number; code: string } | null;
let requests: string[];
let root: Root;

function member(index: number, status = "subscribed"): Member {
  return {
    id: `m${index}`,
    contactId: `c${index}`,
    email: `person${index}@example.com`,
    status,
  };
}

function respond(url: URL, method: string) {
  const [, contactId] = url.pathname.match(/\/members\/([^/]+)/) ?? [];
  if (method === "DELETE" && contactId) {
    members = members.filter((item) => item.contactId !== contactId);
    return { success: true };
  }
  if (method !== "GET") return { success: true };
  if (url.pathname.endsWith("/members")) {
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit"));
    return members.slice(offset, offset + limit);
  }
  return { id: "list", name: "News", memberCount: members.length };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  members = [member(1)];
  failing = null;
  requests = [];
  workspace.role = "owner";
  organization.planTier = "tier";
  push.mockClear();
  vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? "GET";
    if (failing) {
      return Response.json(
        { error: { code: failing.code, message: "Request failed" } },
        { status: failing.status },
      );
    }
    if (method !== "GET") {
      requests.push(`${method} ${url.pathname.split("/contact-lists/")[1]}`);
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
        {
          client: new QueryClient({
            defaultOptions: { queries: { retry: false } },
          }),
        },
        createElement(ContactListDetailView, { listId: "list" }),
      ),
    );
  });
  await settle();
}

function control(label: string) {
  return [
    ...document.querySelectorAll<HTMLElement>("button, [role=menuitem]"),
  ].find(
    (item) =>
      item.textContent === label || item.getAttribute("aria-label") === label,
  );
}

async function press(label: string) {
  const target = control(label);
  if (!target) throw new Error(`No control named "${label}"`);
  await act(async () => target.click());
  await settle();
}

const text = () => document.body.textContent;

it("pages members and steps back when the last page becomes empty", async () => {
  members = Array.from({ length: 51 }, (_, index) => member(index + 1));
  await mount();
  expect(text()).toContain("person50@example.com");
  expect(text()).not.toContain("person51@example.com");

  await press("Next");
  expect(text()).toContain("person51@example.com");
  expect(text()).not.toContain("person50@example.com");

  await press("Actions for person51@example.com");
  await press("Remove from list");
  await press("Remove from list");
  expect(requests).toEqual(["DELETE list/members/c51"]);
  expect(text()).toContain("person50@example.com");
  expect(control("Next")).toBeUndefined();
});

it.each([
  [
    "pending",
    ["Resend confirmation email", "Unsubscribe from list", "Remove from list"],
  ],
  ["subscribed", ["Unsubscribe from list", "Remove from list"]],
  ["unsubscribed", ["Remove from list"]],
])("offers a %s member only allowed changes", async (status, actions) => {
  members = [member(1, status)];
  await mount();
  await press("Actions for person1@example.com");
  expect(
    [...document.querySelectorAll("[role=menuitem]")].map(
      (item) => item.textContent,
    ),
  ).toEqual(actions);
});

it("deletes the list after confirmation", async () => {
  await mount();
  await press("More actions");
  await press("Delete list");
  expect(text()).toContain("can't go out");
  expect(requests).toEqual([]);

  await press("Delete list");
  expect(requests).toEqual(["DELETE list"]);
  expect(push).toHaveBeenCalledWith("/acme/contacts/lists");
});

it("tells a missing list from a failed load", async () => {
  failing = { status: 404, code: "NOT_FOUND" };
  await mount();
  expect(text()).toContain("List not found");
  await act(async () => root.unmount());

  failing = { status: 500, code: "INTERNAL_ERROR" };
  await mount();
  expect(text()).toContain("We couldn't load this list");
  failing = null;
  await press("Try again");
  expect(text()).toContain("person1@example.com");
});

it.each([
  ["members", () => (workspace.role = "member")],
  ["a locked organization", () => (organization.planTier = null)],
])("is read-only for %s", async (_who, arrange) => {
  arrange();
  await mount();
  expect(text()).toContain("person1@example.com");
  expect(document.querySelectorAll("button")).toHaveLength(0);
});
