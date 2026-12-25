import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { type CampaignsSelect, type Database } from "@repo/db";
import { type PlanLimitsService } from "src/billing/plan-limits.service";
import { type SendProvidersService } from "src/send-providers/send-providers.service";
import { CampaignReadinessService } from "./campaign-readiness.service";

jest.mock("@repo/email-renderer", () => ({}));

describe("CampaignReadinessService", () => {
  const address = {
    streetLine1: "1 High Street",
    streetLine2: "",
    city: "Leeds",
    state: "",
    postalCode: "LS1",
    country: "UK",
  };
  const campaign = {
    workspaceId: "workspace",
    templateId: "template",
    listId: "list",
    sendProviderId: null,
    subject: null,
    physicalAddress: null,
  } as CampaignsSelect;

  let context: object;
  let eligible: number;
  const getForSending = jest.fn();
  const assertCanSend = jest.fn();
  // The count query names its column "value".
  const db = {
    select: (fields: object) => {
      const rows = "value" in fields ? [{ value: eligible }] : [context];
      const chain = {
        from: () => chain,
        innerJoin: () => chain,
        where: () => Promise.resolve(rows),
      };
      return chain;
    },
  };
  const service = new CampaignReadinessService(
    db as unknown as Database,
    { getForSending } as unknown as SendProvidersService,
    { assertCanSend } as unknown as PlanLimitsService,
  );

  beforeEach(() => {
    context = {
      organizationId: "organization",
      workspaceAddress: address,
      templateContent: { settings: { subject: "Hello" } },
      templateArchivedAt: null,
    };
    eligible = 3;
    getForSending.mockReset().mockResolvedValue({ sendProviderId: "default" });
    assertCanSend.mockReset().mockResolvedValue(undefined);
  });

  it("returns the provider and checks the plan limit", async () => {
    await expect(service.assertReady(campaign)).resolves.toEqual({
      sendProviderId: "default",
    });
    expect(assertCanSend).toHaveBeenCalledWith("organization", 3);
  });

  it("lists every problem at once", async () => {
    context = {
      ...context,
      workspaceAddress: null,
      templateContent: { settings: { subject: "  " } },
      templateArchivedAt: new Date(),
    };
    getForSending.mockRejectedValue(
      new BadRequestException("Add a send provider."),
    );
    const error = (await service
      .assertReady({ ...campaign, listId: null })
      .catch((reason: unknown) => reason)) as BadRequestException;

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toMatchObject({
      details: [
        "The template is archived.",
        "The campaign has no contact list.",
        "Add a send provider.",
        "There is no postal address. Add one to the campaign or in workspace settings.",
        "The campaign has no subject line.",
      ],
    });
    expect(assertCanSend).not.toHaveBeenCalled();
  });

  it("accepts campaign overrides for subject and address", async () => {
    context = {
      ...context,
      workspaceAddress: null,
      templateContent: { settings: {} },
    };
    await expect(
      service.assertReady({
        ...campaign,
        subject: "Override",
        physicalAddress: address,
      }),
    ).resolves.toBeDefined();
  });

  it("rejects an empty audience", async () => {
    eligible = 0;
    await expect(service.assertReady(campaign)).rejects.toThrow(
      "No one on the contact list can receive this email.",
    );
  });

  it.each([
    [getForSending, new ServiceUnavailableException()],
    [assertCanSend, new ForbiddenException()],
  ])("passes other errors through", async (mock, error) => {
    mock.mockRejectedValue(error);
    await expect(service.assertReady(campaign)).rejects.toBe(error);
  });
});
