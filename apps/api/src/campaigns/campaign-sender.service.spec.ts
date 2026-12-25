import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { DEFAULT_TEMPLATE_CONTENT } from "@repo/shared";
import {
  SendProviderError,
  type DeliverInput,
} from "src/send-providers/send-provider";
import { type SendProvidersService } from "src/send-providers/send-providers.service";
import { type CampaignReadinessService } from "./campaign-readiness.service";
import {
  type CampaignSendStore,
  type QueuedRecipient,
} from "./campaign-send.store";
import { CampaignSenderService } from "./campaign-sender.service";
import { type SendQueueService } from "./send-queue.service";

type Campaign = QueuedRecipient["campaign"];
type Recipient = QueuedRecipient["recipient"];
type Contact = NonNullable<QueuedRecipient["contact"]>;

const address = {
  streetLine1: "1 High Street",
  streetLine2: "",
  city: "Leeds",
  state: "",
  postalCode: "LS1",
  country: "UK",
};

/** Keeps the store's rules in memory. The SQL itself is covered by the store spec and e2e. */
class FakeStore {
  campaign = {
    id: "campaign",
    workspaceId: "workspace",
    status: "sending",
    listId: "list",
    sendProviderId: "provider",
    templateRevisionId: null,
    failureReason: null,
    scheduledAt: null,
    subject: "Hi {{firstName}}",
    fromName: null,
    fromEmail: null,
    replyTo: null,
    physicalAddress: null,
  } as unknown as Campaign;
  workspaceAddress: typeof address | null = address;
  contacts = new Map<string, Contact>();
  ineligible = new Set<string>();
  recipients = new Map<string, Recipient>();
  stale: string[] = [];
  stalled: string[] = [];

  findRevisionContent = jest.fn().mockResolvedValue(DEFAULT_TEMPLATE_CONTENT);

  addContact(id: string, fields: Partial<Contact> = {}) {
    this.contacts.set(id, {
      id,
      email: `${id}@example.com`,
      firstName: id,
      lastName: null,
      attributes: {},
      ...fields,
    } as Contact);
  }

  private inStatus(...statuses: string[]) {
    return [...this.recipients.values()].filter(({ status }) =>
      statuses.includes(status),
    );
  }

  touchSending() {
    return Promise.resolve(
      this.campaign.status === "sending" ? { ...this.campaign } : undefined,
    );
  }

  pinAudience() {
    if (
      this.campaign.status === "sending" &&
      !this.campaign.templateRevisionId
    ) {
      this.campaign.templateRevisionId = "revision";
      for (const { id, email } of this.contacts.values()) {
        this.recipients.set(id, {
          id,
          contactId: id,
          email,
          unsubscribeToken: `token-${id}`,
          status: "queued",
          error: null,
        } as Recipient);
      }
    }
    return Promise.resolve();
  }

  async *queuedRecipientIds() {
    yield await Promise.resolve(this.inStatus("queued").map(({ id }) => id));
  }

  findQueuedRecipient(id: string) {
    const recipient = this.recipients.get(id);
    if (
      recipient?.status !== "queued" ||
      this.campaign.status !== "sending"
    ) {
      return Promise.resolve(undefined);
    }
    return Promise.resolve({
      recipient: { ...recipient },
      campaign: { ...this.campaign },
      workspaceName: "Acme",
      workspaceAddress: this.workspaceAddress,
      listName: "News",
      contact: this.ineligible.has(id) ? null : this.contacts.get(id),
    });
  }

  claimRecipient(id: string) {
    return Promise.resolve(this.move(id, "queued", "sending"));
  }
  releaseRecipient(id: string) {
    return Promise.resolve(void this.move(id, "sending", "queued"));
  }
  markSent(id: string, providerMessageId: string) {
    Object.assign(this.recipients.get(id)!, {
      status: "sent",
      providerMessageId,
    });
    return Promise.resolve();
  }
  markFailed(id: string, error: string) {
    if (this.move(id, "sending", "failed")) {
      this.recipients.get(id)!.error = error;
    }
    return Promise.resolve();
  }
  dropQueued(id: string) {
    this.recipients.delete(id);
    return Promise.resolve();
  }
  failInterrupted(_before: Date, error: string) {
    for (const id of this.stale) {
      this.move(id, "sending", "failed");
      this.recipients.get(id)!.error = error;
    }
    return Promise.resolve(this.stale.length > 0 ? [this.campaign.id] : []);
  }
  failQueued(_id: string, reason: string) {
    this.campaign.failureReason = reason;
    for (const recipient of this.inStatus("queued")) {
      Object.assign(recipient, { status: "failed", error: reason });
    }
    return Promise.resolve();
  }
  finalise() {
    const { campaign } = this;
    if (
      campaign.status === "sending" &&
      (campaign.templateRevisionId || campaign.failureReason) &&
      this.inStatus("queued", "sending").length === 0
    ) {
      campaign.status = this.inStatus("sent").length > 0 ? "sent" : "failed";
    }
    return Promise.resolve();
  }
  claimDue(now: Date) {
    const { campaign } = this;
    if (campaign.status !== "scheduled" || campaign.scheduledAt! > now) {
      return Promise.resolve([]);
    }
    campaign.status = "sending";
    return Promise.resolve([campaign.id]);
  }
  findStalled() {
    return Promise.resolve(this.stalled);
  }

  private move(id: string, from: string, to: Recipient["status"]) {
    const recipient = this.recipients.get(id);
    if (recipient?.status !== from) {
      return false;
    }
    recipient.status = to;
    return true;
  }
}

describe("CampaignSenderService", () => {
  let store: FakeStore;
  const deliver = jest.fn<Promise<unknown>, [DeliverInput]>();
  const queue = {
    isAvailable: jest.fn(),
    addCampaign: jest.fn(),
    addRecipients: jest.fn(),
  };
  const readiness = { assertReady: jest.fn() };
  const sendProviders = { getForSending: jest.fn() };
  let sender: CampaignSenderService;

  const originalSecret = process.env.APP_SECRET;
  afterAll(() => {
    process.env.APP_SECRET = originalSecret ?? "";
  });

  beforeEach(() => {
    process.env.APP_SECRET = "campaign-sender-spec-campaign-sender-spec";
    jest.resetAllMocks();
    store = new FakeStore();
    store.addContact("ann");
    store.addContact("bob");
    deliver.mockImplementation(({ to }) =>
      Promise.resolve({ providerMessageId: `message-${to}` }),
    );
    queue.isAvailable.mockResolvedValue(true);
    sendProviders.getForSending.mockResolvedValue({
      sendProviderId: "provider",
      provider: { deliver },
      from: { name: "Acme", email: "news@acme.test" },
      replyTo: "help@acme.test",
    });
    sender = new CampaignSenderService(
      store as unknown as CampaignSendStore,
      queue as unknown as SendQueueService,
      readiness as unknown as CampaignReadinessService,
      sendProviders as unknown as SendProvidersService,
    );
  });

  const statusOf = (id: string) => store.recipients.get(id)?.status;

  describe("startCampaign", () => {
    it("pins the audience, queues every recipient and can run again", async () => {
      await sender.startCampaign("campaign");
      await sender.startCampaign("campaign");

      expect(store.campaign.templateRevisionId).toBe("revision");
      expect(queue.addRecipients).toHaveBeenLastCalledWith(["ann", "bob"]);
      expect(readiness.assertReady).toHaveBeenCalledTimes(1);
      expect(store.campaign.status).toBe("sending");
    });

    it("ignores a campaign that went back to draft", async () => {
      store.campaign.status = "draft";
      await sender.startCampaign("campaign");
      expect(store.recipients.size).toBe(0);
      expect(store.campaign.status).toBe("draft");
    });

    it("fails with a reason when the campaign is no longer ready", async () => {
      readiness.assertReady.mockRejectedValue(
        new BadRequestException("The template is archived."),
      );
      await sender.startCampaign("campaign");
      expect(store.campaign).toMatchObject({
        status: "failed",
        failureReason: "The template is archived.",
      });
    });

    it("doesn't fall back to the default when the provider was deleted", async () => {
      store.campaign.sendProviderId = null;
      await sender.startCampaign("campaign");
      expect(readiness.assertReady).not.toHaveBeenCalled();
      expect(store.campaign.failureReason).toBe(
        "The send provider was deleted.",
      );
    });

    it("keeps the campaign going when a check can't run", async () => {
      readiness.assertReady.mockRejectedValue(new ServiceUnavailableException());
      await expect(sender.startCampaign("campaign")).rejects.toThrow();
      expect(store.campaign.status).toBe("sending");
    });
  });

  describe("sendRecipient", () => {
    beforeEach(() => sender.startCampaign("campaign"));

    it("delivers one email per recipient and closes the campaign", async () => {
      await Promise.all([
        sender.sendRecipient("ann", 1),
        sender.sendRecipient("ann", 1),
      ]);
      expect(deliver).toHaveBeenCalledTimes(1);
      expect(store.campaign.status).toBe("sending");

      await sender.sendRecipient("bob", 1);
      expect(store.campaign.status).toBe("sent");
      expect(store.recipients.get("bob")).toMatchObject({
        status: "sent",
        providerMessageId: "message-bob@example.com",
      });
      expect(store.findRevisionContent).toHaveBeenCalledTimes(1);
    });

    it("builds the message from the provider, overrides and merge values", async () => {
      store.campaign.fromName = "Ann at Acme";
      store.campaign.subject = "{{firstName}} {{listName}} {{plan}}";
      store.addContact("ann", {
        attributes: { firstName: "Wrong", listName: "Wrong", plan: "Pro" },
      });
      await sender.sendRecipient("ann", 1);

      const message = deliver.mock.calls[0]![0];
      expect(message).toMatchObject({
        from: { name: "Ann at Acme", email: "news@acme.test" },
        replyTo: "help@acme.test",
        to: "ann@example.com",
        subject: "ann News Pro",
        idempotencyKey: "ann",
        headers: {
          "List-Unsubscribe":
            "<http://localhost:4000/api/unsubscribe/one-click/token-ann>",
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      expect(message.html).toContain("http://localhost:3000/u/token-ann");
      expect(message.html).toContain("http://localhost:4000/api/t/o/ann/");
    });

    it("drops a contact who can no longer be emailed", async () => {
      store.ineligible.add("ann");
      await sender.sendRecipient("ann", 1);
      await sender.sendRecipient("bob", 1);
      expect(deliver).toHaveBeenCalledTimes(1);
      expect(store.recipients.has("ann")).toBe(false);
      expect(store.campaign.status).toBe("sent");
    });

    it.each([
      ["sendProviderId", "The send provider was deleted."],
      ["listId", "The contact list was deleted."],
    ] as const)("stops when %s disappears mid-send", async (field, reason) => {
      await sender.sendRecipient("ann", 1);
      store.campaign[field] = null;
      await sender.sendRecipient("bob", 1);

      expect(deliver).toHaveBeenCalledTimes(1);
      expect(store.recipients.get("bob")).toMatchObject({
        status: "failed",
        error: reason,
      });
      expect(store.campaign).toMatchObject({
        status: "sent",
        failureReason: reason,
      });
    });

    it("fails the campaign when there is no postal address", async () => {
      store.workspaceAddress = null;
      await sender.sendRecipient("ann", 1);
      expect(deliver).not.toHaveBeenCalled();
      expect(store.campaign.status).toBe("failed");
      expect(store.campaign.failureReason).toContain("postal address");
    });

    it("never retries an error that may have sent the email", async () => {
      deliver.mockRejectedValue(new SendProviderError("Could not reach Mailchimp."));
      await expect(sender.sendRecipient("ann", 1)).resolves.toBeUndefined();
      await sender.sendRecipient("ann", 2);
      await sender.sendRecipient("bob", 1);
      expect(deliver).toHaveBeenCalledTimes(2);
      expect(store.recipients.get("ann")?.error).toBe(
        "Could not reach Mailchimp.",
      );
      expect(store.campaign.status).toBe("failed");
    });

    it("doesn't store the message of an unexpected error", async () => {
      jest.spyOn(Logger.prototype, "error").mockImplementation();
      deliver.mockRejectedValue(new Error("secret"));
      await sender.sendRecipient("ann", 1);
      expect(store.recipients.get("ann")?.error).toBe(
        "The email could not be sent.",
      );
    });

    it("queues the recipient again after a rate limit, up to a limit", async () => {
      deliver.mockRejectedValue(new SendProviderError("Slow down", [], true));

      await expect(sender.sendRecipient("ann", 1)).resolves.toEqual({
        retryInMs: 5000,
      });
      expect(statusOf("ann")).toBe("queued");
      await expect(sender.sendRecipient("ann", 9)).resolves.toEqual({
        retryInMs: 300_000,
      });
      await expect(sender.sendRecipient("ann", 10)).resolves.toBeUndefined();
      expect(statusOf("ann")).toBe("failed");
    });

    it("leaves the recipient queued when the provider can't be loaded", async () => {
      sendProviders.getForSending.mockRejectedValue(
        new ServiceUnavailableException(),
      );
      await expect(sender.sendRecipient("ann", 1)).rejects.toThrow();
      expect(statusOf("ann")).toBe("queued");
    });
  });

  it("leaves the recipient queued when APP_SECRET is missing", async () => {
    await sender.startCampaign("campaign");
    process.env.APP_SECRET = "";
    await expect(sender.sendRecipient("ann", 1)).rejects.toThrow("APP_SECRET");
    expect(statusOf("ann")).toBe("queued");
    expect(store.campaign.status).toBe("sending");
  });

  describe("sweep", () => {
    const now = new Date("2030-01-01T10:00:00Z");

    beforeEach(() => {
      store.campaign.status = "scheduled";
      store.campaign.scheduledAt = now;
    });

    it("starts due campaigns once", async () => {
      await sender.sweep(new Date(now.getTime() - 1));
      expect(queue.addCampaign).not.toHaveBeenCalled();
      await sender.sweep(now);
      await sender.sweep(now);
      expect(queue.addCampaign).toHaveBeenCalledTimes(1);
    });

    it("leaves campaigns scheduled while Redis is down", async () => {
      queue.isAvailable.mockResolvedValue(false);
      await sender.sweep(now);
      expect(store.campaign.status).toBe("scheduled");
    });

    it("fails interrupted recipients and queues stalled campaigns", async () => {
      store.campaign.status = "sending";
      await store.pinAudience();
      store.recipients.get("ann")!.status = "sending";
      store.recipients.get("bob")!.status = "sent";
      store.stale = ["ann"];
      store.stalled = ["campaign"];
      await sender.sweep(now);

      expect(statusOf("ann")).toBe("failed");
      expect(store.campaign.status).toBe("sent");
      expect(deliver).not.toHaveBeenCalled();
      expect(queue.addCampaign).toHaveBeenCalledWith("campaign");
    });
  });
});
