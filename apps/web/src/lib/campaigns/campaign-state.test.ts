// @vitest-environment happy-dom
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import {
  createContentBlock,
  createEmptyTemplateContent,
  type CampaignStatus,
} from "@repo/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  campaignActions,
  campaignChecklist,
  campaignPollInterval,
  sendProgress,
  type ChecklistInput,
} from "./campaign-state";

const address = {
  streetLine1: "1 High Street",
  streetLine2: "",
  city: "Leeds",
  state: "",
  postalCode: "LS1 1AA",
  country: "UK",
};

function template(subject = "Hello", footerAddress?: string) {
  const content = createEmptyTemplateContent();
  content.settings.subject = subject;
  if (footerAddress) {
    const footer = createContentBlock("footer");
    if (footer.type === "footer") {
      footer.props.address = footerAddress;
    }
    content.body[0]!.children[0]!.children[0]!.children.push(footer);
  }
  return { id: "template", content };
}

const ready: ChecklistInput = {
  templateId: "template",
  subject: "",
  listId: "list",
  sendProviderId: null,
  physicalAddress: null,
  workspaceAddress: address,
  templates: [template()],
  providers: [{ id: "provider", isDefault: true }],
  eligibleCount: 3,
};

function statusOf(
  key: ReturnType<typeof campaignChecklist>[number]["key"],
  overrides: Partial<ChecklistInput>,
) {
  return campaignChecklist({ ...ready, ...overrides }).find(
    (item) => item.key === key,
  )?.status;
}

describe("campaignChecklist", () => {
  it("is complete when everything is set", () => {
    expect(campaignChecklist(ready).map((item) => item.status)).toEqual(
      Array(5).fill("done"),
    );
  });

  it("needs a template that is still active", () => {
    expect(statusOf("template", { templates: [] })).toBe("missing");
    expect(statusOf("template", { templates: undefined })).toBe("unknown");
  });

  it("takes the subject from the campaign or the template", () => {
    const templates = [template("")];
    expect(statusOf("subject", { templates })).toBe("missing");
    expect(statusOf("subject", { templates, subject: "Sale" })).toBe("done");
  });

  it("needs a list with at least one eligible contact", () => {
    expect(statusOf("list", { listId: null })).toBe("missing");
    expect(statusOf("list", { eligibleCount: 0 })).toBe("missing");
    expect(statusOf("list", { eligibleCount: undefined })).toBe("unknown");
  });

  it("falls back to the default provider", () => {
    const providers = [{ id: "provider", isDefault: false }];
    expect(statusOf("provider", { providers })).toBe("missing");
    expect(
      statusOf("provider", { providers, sendProviderId: "provider" }),
    ).toBe("done");
    expect(statusOf("provider", { sendProviderId: "gone" })).toBe("missing");
    expect(statusOf("provider", { providers: undefined })).toBe("unknown");
  });

  it("accepts an address from the campaign, workspace or template footer", () => {
    const workspaceAddress = null;
    expect(statusOf("address", { workspaceAddress })).toBe("missing");
    expect(
      statusOf("address", { workspaceAddress, physicalAddress: address }),
    ).toBe("done");
    expect(
      statusOf("address", {
        workspaceAddress,
        templates: [template("Hello", "1 High Street, Leeds")],
      }),
    ).toBe("done");
  });
});

describe("campaignActions", () => {
  const admin = { canManage: true, locked: false };

  it.each<[CampaignStatus, { edit: boolean; cancel: boolean }]>([
    ["draft", { edit: true, cancel: false }],
    ["scheduled", { edit: false, cancel: true }],
    ["sending", { edit: false, cancel: false }],
    ["sent", { edit: false, cancel: false }],
    ["failed", { edit: false, cancel: false }],
  ])("allows the right actions for %s", (status, expected) => {
    expect(campaignActions(status, admin)).toEqual({
      ...expected,
      duplicate: true,
    });
  });

  it("gives members no actions", () => {
    for (const status of ["draft", "scheduled", "sent"] as const) {
      expect(
        campaignActions(status, { canManage: false, locked: false }),
      ).toEqual({ edit: false, cancel: false, duplicate: false });
    }
  });

  it("only leaves canceling a schedule when the workspace is locked", () => {
    const locked = { canManage: true, locked: true };
    expect(campaignActions("draft", locked).edit).toBe(false);
    expect(campaignActions("scheduled", locked)).toEqual({
      edit: false,
      cancel: true,
      duplicate: false,
    });
  });
});

describe("sendProgress", () => {
  it("counts failed recipients as done", () => {
    expect(
      sendProgress({ queued: 5, sending: 1, sent: 3, failed: 1 }),
    ).toEqual({ done: 4, total: 10 });
  });
});

describe("campaign polling", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("stops once the campaign is no longer sending", async () => {
    const responses: CampaignStatus[] = ["sending", "sending", "sent"];
    const queryFn = vi.fn(async () => ({ status: responses.shift() ?? "sent" }));
    const client = new QueryClient();
    const unsubscribe = new QueryObserver<{ status: CampaignStatus }>(client, {
      queryKey: ["campaign"],
      queryFn,
      refetchInterval: (query) => campaignPollInterval(query.state.data?.status),
    }).subscribe(() => {});

    await vi.advanceTimersByTimeAsync(60_000);
    expect(queryFn).toHaveBeenCalledTimes(3);
    unsubscribe();
    client.clear();
  });

  it.each(["draft", "scheduled", "sent", "failed"] as const)(
    "does not poll while %s",
    (status) => {
      expect(campaignPollInterval(status)).toBe(false);
    },
  );
});
