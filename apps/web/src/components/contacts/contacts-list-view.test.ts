// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/contexts/session-context", () => ({
  useSession: () => ({
    token: "token",
    organizations: [{ id: "org", planTier: "tier" }],
  }),
}));
vi.mock("@/contexts/workspace-context", () => ({
  useWorkspace: () => ({
    workspace: {
      id: "workspace",
      slug: "acme",
      role: "owner",
      organizationId: "org",
    },
  }),
}));

import { ContactsListView } from "./contacts-list-view";

let emails: string[];
let isFailing: boolean;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  emails = [];
  isFailing = false;
  vi.stubGlobal("fetch", async (input: string) => {
    if (isFailing) {
      return Response.json(
        { error: { code: "INTERNAL_ERROR", message: "Request failed" } },
        { status: 500 },
      );
    }
    const params = new URL(input).searchParams;
    const offset = Number(params.get("offset") ?? 0);
    return Response.json({
      data: emails
        .filter((email) => email.includes(params.get("search") ?? ""))
        .slice(offset, offset + Number(params.get("limit")))
        .map((email) => ({ id: email, email })),
    });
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
        createElement(ContactsListView),
      ),
    );
  });
  await settle();
}

async function search(value: string) {
  const input = document.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

async function press(label: string) {
  const target = [...document.querySelectorAll("button")].find(
    (item) => item.textContent === label,
  );
  if (!target) throw new Error(`No button named "${label}"`);
  await act(async () => target.click());
  await settle();
}

const text = () => document.body.textContent;

it("offers a retry when contacts fail to load", async () => {
  isFailing = true;
  await mount();
  expect(text()).toContain("We couldn't load contacts");
  expect(text()).not.toContain("No contacts yet");

  isFailing = false;
  await press("Try again");
  expect(text()).toContain("No contacts yet");
});

it("goes back to page one for a new search and tells no match from no contacts", async () => {
  emails = Array.from(
    { length: 51 },
    (_, index) => `p${index + 1}@example.com`,
  );
  await mount();
  await press("Next");
  expect(text()).toContain("p51@example.com");

  await search("p7@");
  expect(text()).toContain("p7@example.com");

  await search("nobody");
  expect(text()).toContain("No contacts found");

  await press("Clear search");
  expect(text()).toContain("p1@example.com");
  expect(text()).not.toContain("p51@example.com");
});
