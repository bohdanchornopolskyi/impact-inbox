import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { getTableColumns } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pg-proxy";
import { campaigns, type Database } from "@repo/db";
import { type ContactListsService } from "src/contacts/contact-lists.service";
import { SendProvidersService } from "src/send-providers/send-providers.service";
import { type TestSendService } from "src/send-providers/test-send.service";
import { type TemplatesService } from "src/templates/templates.service";
import { type CampaignReadinessService } from "./campaign-readiness.service";
import { CampaignSendStore } from "./campaign-send.store";
import { CampaignsService } from "./campaigns.service";
import { type SendQueueService } from "./send-queue.service";

jest.mock("@repo/email-renderer", () => ({}));

describe("CampaignsService", () => {
  let row: Record<string, unknown>;
  let written: unknown[][];
  const query = jest.fn((text: string, params: unknown[]) => {
    if (text.startsWith("select")) {
      const isCampaign = text.includes('from "campaigns"');
      const values = Object.keys(getTableColumns(campaigns)).map(
        (key) => row[key] ?? null,
      );
      return Promise.resolve({ rows: isCampaign ? [values] : [] });
    }
    queries.push([text, params]);
    return Promise.resolve({ rows: written });
  });
  const queries: [string, unknown[]][] = [];
  const templatesService = { getTemplate: jest.fn() };
  const contactListsService = { findList: jest.fn() };
  const readiness = { assertReady: jest.fn() };
  const db = drizzle(query) as unknown as Database;
  const store = Object.assign(new CampaignSendStore(db, {} as never), {
    claimDraft: jest.fn(),
    releaseDraft: jest.fn(),
  });
  const queue = { assertAvailable: jest.fn(), addCampaign: jest.fn() };
  const testSendService = { sendTest: jest.fn() };
  let service: CampaignsService;

  beforeEach(() => {
    jest.clearAllMocks();
    queries.length = 0;
    row = {
      id: "campaign",
      workspaceId: "workspace",
      name: "Spring",
      templateId: "template",
      templateRevisionId: "revision",
      listId: "list",
      sendProviderId: "provider",
      subject: "Hello",
      status: "draft",
      scheduledAt: "2030-01-01 10:00:00",
      createdAt: "2029-01-01 10:00:00",
      updatedAt: "2029-01-01 10:00:00",
    };
    written = [["campaign"]];
    templatesService.getTemplate.mockResolvedValue({ archivedAt: null });
    contactListsService.findList.mockResolvedValue({});
    readiness.assertReady.mockResolvedValue({ sendProviderId: "provider" });
    store.claimDraft.mockResolvedValue(true);
    store.releaseDraft.mockResolvedValue(true);
    queue.assertAvailable.mockResolvedValue(undefined);
    queue.addCampaign.mockResolvedValue(undefined);
    service = new CampaignsService(
      db,
      templatesService as unknown as TemplatesService,
      contactListsService as unknown as ContactListsService,
      new SendProvidersService(db),
      readiness as unknown as CampaignReadinessService,
      store,
      queue as unknown as SendQueueService,
      testSendService as unknown as TestSendService,
    );
    jest
      .spyOn(service, "getCampaign")
      .mockResolvedValue({ id: "campaign" } as never);
  });

  describe("references", () => {
    const input = { name: "Spring", templateId: "template" };

    it("rejects an archived template", async () => {
      templatesService.getTemplate.mockResolvedValue({
        archivedAt: new Date(),
      });
      await expect(service.createCampaign("workspace", input)).rejects.toThrow(
        BadRequestException,
      );
      expect(queries).toHaveLength(0);
    });

    it("rejects a list or provider from another workspace", async () => {
      await expect(
        service.updateCampaign("workspace", "campaign", {
          sendProviderId: "other",
        }),
      ).rejects.toThrow("Send provider not found");

      contactListsService.findList.mockRejectedValue(new NotFoundException());
      await expect(
        service.updateCampaign("workspace", "campaign", { listId: "other" }),
      ).rejects.toThrow(NotFoundException);
      expect(contactListsService.findList).toHaveBeenCalledWith(
        "workspace",
        "other",
      );
      expect(queries).toHaveLength(0);
    });
  });

  it("refuses to change or delete a campaign that left draft", async () => {
    written = [];
    await expect(
      service.updateCampaign("workspace", "campaign", { name: "New" }),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.deleteCampaign("workspace", "campaign"),
    ).rejects.toThrow(ConflictException);
    for (const [text, params] of queries) {
      expect(text).toContain('"campaigns"."status" = ');
      expect(params).toContain("draft");
    }
  });

  describe("sendCampaign", () => {
    const send = () => service.sendCampaign("workspace", "campaign");

    it("claims the draft before queuing it", async () => {
      await send();
      expect(store.claimDraft.mock.invocationCallOrder[0]).toBeLessThan(
        queue.addCampaign.mock.invocationCallOrder[0]!,
      );
      expect(store.releaseDraft).not.toHaveBeenCalled();
    });

    it("leaves the draft alone when Redis is down", async () => {
      queue.assertAvailable.mockRejectedValue(
        new ServiceUnavailableException(),
      );
      await expect(send()).rejects.toThrow(ServiceUnavailableException);
      expect(store.claimDraft).not.toHaveBeenCalled();
    });

    it("returns to draft when queuing fails", async () => {
      queue.addCampaign.mockRejectedValue(new Error("closed"));
      await expect(send()).rejects.toThrow(ServiceUnavailableException);
      expect(store.releaseDraft).toHaveBeenCalledTimes(1);
    });

    it("reports success when a worker started despite the queue error", async () => {
      queue.addCampaign.mockRejectedValue(new Error("timeout"));
      store.releaseDraft.mockResolvedValue(false);
      await expect(send()).resolves.toBeDefined();
    });

    it("rejects the second of two clicks", async () => {
      store.claimDraft.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      const results = await Promise.allSettled([send(), send()]);
      expect(results.map(({ status }) => status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
      expect(queue.addCampaign).toHaveBeenCalledTimes(1);
    });

    it("rejects a campaign that isn't a draft", async () => {
      row.status = "scheduled";
      await expect(send()).rejects.toThrow(ConflictException);
    });
  });

  it("can't cancel once sending has started", async () => {
    written = [];
    await expect(
      service.cancelCampaign("workspace", "campaign"),
    ).rejects.toThrow(ConflictException);
    expect(queries[0]![1]).toContain("scheduled");
  });

  it("stores the provider when scheduling", async () => {
    await service.scheduleCampaign("workspace", "campaign", {
      scheduledAt: new Date("2031-01-01T00:00:00Z"),
    });
    expect(queries[0]![1]).toEqual(
      expect.arrayContaining([
        "provider",
        "scheduled",
        "2031-01-01T00:00:00.000Z",
      ]),
    );
  });

  it("duplicates the settings but not the revision or schedule", async () => {
    row.status = "sent";
    await service.duplicateCampaign("workspace", "campaign");
    const params = queries[0]![1];
    expect(params).toEqual(
      expect.arrayContaining(["Spring (copy)", "template", "list", "Hello"]),
    );
    expect(params).not.toContain("revision");
    expect(params).not.toContain("sent");
    expect(params.join()).not.toContain("2030-01-01");
  });
});
