// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  createEmptyTemplateContent,
  type CampaignDetailData,
} from "@repo/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/contexts/session-context", () => ({
  useSession: () => ({ token: "token", organizations: [] }),
}));
const workspace = {
  id: "workspace",
  slug: "acme",
  role: "owner",
  physicalAddress: {
    streetLine1: "1 High Street",
    streetLine2: "",
    city: "Leeds",
    state: "",
    postalCode: "",
    country: "UK",
  },
};
vi.mock("@/contexts/workspace-context", () => ({
  useWorkspace: () => ({ workspace }),
}));

import { CampaignDraftEditor } from "./campaign-draft-editor";

const templateId = "3f0e8f3c-6d0b-4a53-9d0e-0f4f7c1f7a11";
let campaign: CampaignDetailData;
let requests: string[];
let failMethod: string | undefined;
let root: Root;

function respond(path: string, method: string, body: unknown) {
  if (path.endsWith("/templates")) {
    const content = createEmptyTemplateContent();
    content.settings.subject = "Hello";
    return [{ id: templateId, name: "News", content, listPreviewHtml: null }];
  }
  if (path.endsWith("/contact-lists")) {
    return [{ id: "list", name: "Customers", memberCount: 3 }];
  }
  if (path.endsWith("/send-providers")) {
    return [{ id: "provider", name: "Main", isDefault: true }];
  }
  if (path.endsWith("/audience")) {
    return { eligibleCount: 2 };
  }
  if (method === "PATCH") {
    campaign = { ...campaign, ...(body as Partial<CampaignDetailData>) };
  }
  return campaign;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  requests = [];
  failMethod = undefined;
  campaign = {
    id: "campaign",
    name: "Spring sale",
    status: "draft",
    templateId,
    templateName: "News",
    listId: "list",
    listName: "Customers",
    sendProviderId: null,
    subject: null,
    fromName: null,
    fromEmail: null,
    replyTo: null,
    physicalAddress: null,
  } as CampaignDetailData;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    const method = init.method ?? "GET";
    if (method !== "GET") {
      requests.push(`${method} ${path.split("/campaigns/")[1]}`);
    }
    if (method === failMethod) {
      return Response.json(
        { error: { code: "CONFLICT", message: "No" } },
        { status: 409 },
      );
    }
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    return Response.json({ data: respond(path, method, body) });
  });
});

async function mount(canEdit = true) {
  const container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(CampaignDraftEditor, { campaign, canEdit }),
      ),
    );
  });
  await settle();
}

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

function button(label: string | RegExp) {
  return [...document.querySelectorAll("button")].find((item) =>
    typeof label === "string"
      ? item.textContent === label
      : label.test(item.textContent ?? ""),
  );
}

async function click(label: string | RegExp) {
  await act(async () => button(label)?.click());
  await settle();
}

async function editSubject(value: string) {
  const input = document.querySelector<HTMLInputElement>(
    'input[name="subject"]',
  )!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** The toolbar button, and the one in the pop-up while it is open. */
function scheduleButtons() {
  return [...document.querySelectorAll("button")].filter(
    (item) => item.textContent === "Schedule",
  );
}

async function submitSchedule() {
  await click("Schedule");
  expect(scheduleButtons()).toHaveLength(2);
  await act(async () => scheduleButtons()[1]!.click());
  await settle();
}

it("saves unsaved edits before it asks to send", async () => {
  await mount();
  await editSubject("Big sale");
  await click("Send now");

  expect(requests).toEqual(["PATCH campaign"]);
  expect(campaign.subject).toBe("Big sale");
  expect(document.body.textContent).toContain(
    "It goes to 2 contacts on Customers.",
  );

  await click("Send to 2 contacts");
  expect(requests).toEqual(["PATCH campaign", "POST campaign/send"]);
});

it("does not send when the save fails, and keeps the edit", async () => {
  failMethod = "PATCH";
  await mount();
  await editSubject("Big sale");
  await click("Send now");

  expect(requests).toEqual(["PATCH campaign"]);
  expect(button(/^Send to/)).toBeUndefined();
  expect(
    document.querySelector<HTMLInputElement>('input[name="subject"]')?.value,
  ).toBe("Big sale");
});

it("saves before it schedules", async () => {
  await mount();
  await editSubject("Big sale");
  await submitSchedule();

  expect(requests).toEqual(["PATCH campaign", "POST campaign/schedule"]);
  expect(scheduleButtons()).toHaveLength(1);
});

it.each([
  ["saving", "PATCH"],
  ["scheduling", "POST"],
])("keeps the schedule pop-up open when %s fails", async (_step, method) => {
  failMethod = method;
  await mount();
  await editSubject("Big sale");
  await submitSchedule();

  expect(requests.at(-1)).toMatch(method);
  expect(scheduleButtons()).toHaveLength(2);
});

it("notices edits after a save", async () => {
  await mount();
  await editSubject("Big sale");
  await click("Save changes");
  expect(document.body.textContent).toContain("No unsaved changes");

  await editSubject("Bigger sale");
  expect(document.body.textContent).toContain("1 unsaved change");
  await click("Save changes");
  expect(campaign.subject).toBe("Bigger sale");
});

it("notices edits after discarding", async () => {
  await mount();
  await editSubject("Big sale");
  await click("Discard");
  expect(
    document.querySelector<HTMLInputElement>('input[name="subject"]')?.value,
  ).toBe("");
  expect(document.body.textContent).toContain("No unsaved changes");

  await editSubject("Bigger sale");
  expect(document.body.textContent).toContain("1 unsaved change");
});

it("is read-only for members", async () => {
  await mount(false);

  for (const label of ["Send now", "Schedule", "Save changes"]) {
    expect(button(label)).toBeUndefined();
  }
  const fields = [
    ...document.querySelectorAll<HTMLInputElement>("form input, form select"),
  ];
  expect(fields.length).toBeGreaterThan(0);
  expect(fields.every((field) => field.disabled)).toBe(true);
});

it("asks before a link drops unsaved edits", async () => {
  const confirm = vi.fn(() => false);
  vi.stubGlobal("confirm", confirm);
  await mount();
  const link = document.querySelector<HTMLAnchorElement>("a[href]")!;
  const follow = () =>
    link.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
  link.addEventListener("click", (event) => event.preventDefault());

  follow();
  expect(confirm).not.toHaveBeenCalled();

  await editSubject("Big sale");
  expect(follow()).toBe(false);
  expect(confirm).toHaveBeenCalledOnce();
});

it("puts a merge tag at the caret and keeps typing there", async () => {
  await mount();
  await editSubject("Hi , welcome");
  const input = document.querySelector<HTMLInputElement>(
    'input[name="subject"]',
  )!;
  input.setSelectionRange(3, 3);

  await click("Merge tags");
  await click(/^First name/);
  const fallback = document.querySelector<HTMLInputElement>(
    'input[aria-label="Fallback"]',
  )!;
  expect(document.activeElement).toBe(fallback);
  await act(async () =>
    fallback.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    ),
  );
  await settle();

  expect(input.value).toBe("Hi {{firstName}}, welcome");
  expect(document.activeElement).toBe(input);
  expect(input.selectionStart).toBe("Hi {{firstName}}".length);

  await click("Save changes");
  expect(campaign.subject).toBe("Hi {{firstName}}, welcome");
});
