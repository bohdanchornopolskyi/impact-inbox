import { drizzle } from "drizzle-orm/pg-proxy";
import { type CampaignsSelect, type Database } from "@repo/db";
import { type TemplateRevisionsService } from "src/templates/template-revisions.service";
import { CampaignSendStore } from "./campaign-send.store";

describe("CampaignSendStore", () => {
  const query = jest.fn<Promise<{ rows: unknown[] }>, [string, unknown[]]>();
  const store = new CampaignSendStore(
    drizzle(query) as unknown as Database,
    {} as TemplateRevisionsService,
  );
  const campaign = {
    id: "campaign",
    sendProviderId: null,
    updatedAt: new Date("2030-01-01T10:00:00.123Z"),
  } as CampaignsSelect;

  beforeEach(() => query.mockReset().mockResolvedValue({ rows: [] }));

  const lastWhere = () => {
    const [text, params] = query.mock.calls.at(-1)!;
    const where = text.slice(text.indexOf(" where "));
    return where.replace(/\$(\d+)/g, (_match, index: string) =>
      String(params[Number(index) - 1]),
    );
  };

  it("claims a draft only while it is an unchanged draft", async () => {
    await expect(store.claimDraft(campaign, "provider")).resolves.toBe(false);
    expect(lastWhere()).toContain('"status" = draft');
    expect(lastWhere()).toContain(
      `"updated_at") = 2030-01-01T10:00:00.123Z`,
    );

    query.mockResolvedValue({ rows: [["campaign"]] });
    await expect(store.claimDraft(campaign, "provider")).resolves.toBe(true);
  });

  it("returns a campaign to draft only before its revision is pinned", async () => {
    await store.releaseDraft(campaign);
    expect(lastWhere()).toContain('"status" = sending');
    expect(lastWhere()).toContain('"template_revision_id" is null');
  });

  it("claims only campaigns that are still scheduled and due", async () => {
    query.mockResolvedValue({ rows: [["a"], ["b"]] });
    await expect(
      store.claimDue(new Date("2030-01-01T10:00:00Z")),
    ).resolves.toEqual(["a", "b"]);
    expect(lastWhere()).toContain('"status" = scheduled');
    expect(lastWhere()).toContain('"scheduled_at" <= 2030-01-01T10:00:00.000Z');
  });

  it("claims a recipient only while it is queued and eligible", async () => {
    await expect(store.claimRecipient("recipient")).resolves.toBe(false);
    const where = lastWhere();
    expect(where).toContain('"recipient_sends"."status" = queued');
    expect(where).toContain('"list_members"."status" = subscribed');
    expect(where).toContain('"contacts"."global_unsubscribed_at" is null');
    expect(where).toContain('"contacts"."suppressed_at" is null');
    expect(where).toContain('"campaigns"."status" = sending');
  });

  it("closes a campaign only when nothing is queued or sending", async () => {
    await store.finalise("campaign");
    expect(lastWhere()).toContain("not exists (select");
    expect(lastWhere()).toContain("in (queued, sending)");
    expect(lastWhere()).toContain('"campaigns"."status" = sending');
  });
});
