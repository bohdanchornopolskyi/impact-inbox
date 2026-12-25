import { BadRequestException } from "@nestjs/common";
import {
  createContentBlock,
  createEmptyTemplateContent,
  type ContentBlock,
} from "@repo/shared";
import {
  SendProviderError,
  type DeliverInput,
  type DeliverResult,
} from "./send-provider";
import { TestSendService } from "./test-send.service";

const address = {
  streetLine1: "1 Real Street",
  streetLine2: "",
  city: "Leeds",
  state: "",
  postalCode: "LS1",
  country: "UK",
};
const user = { email: "me@acme.test" };

function templateContent() {
  const content = createEmptyTemplateContent();
  content.settings.subject = "Hi {{firstName}}";
  content.body[0]!.children[0]!.children[0]!.children = [
    {
      ...createContentBlock("text"),
      props: { text: "For {{firstName}} {{plan}}" },
    } as ContentBlock,
    {
      ...createContentBlock("button"),
      props: { text: "Shop", href: "https://shop.test/sale" },
    } as ContentBlock,
  ];
  return content;
}

describe("TestSendService", () => {
  const deliver = jest.fn<Promise<DeliverResult>, [DeliverInput]>();
  const getForSending = jest.fn();
  const findContact = jest.fn();
  const where = jest.fn();
  const db = { select: () => ({ from: () => ({ where }) }) };
  const service = new TestSendService(
    db as never,
    { getForSending } as never,
    { findContact } as never,
  );
  const request = {
    workspaceId: "w1",
    user,
    content: templateContent(),
    sendProviderId: null,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    where.mockResolvedValue([{ name: "Acme", physicalAddress: address }]);
    deliver.mockResolvedValue({ providerMessageId: "1" });
    getForSending.mockResolvedValue({
      sendProviderId: "p1",
      provider: { deliver },
      from: { name: "Acme", email: "news@acme.test" },
      replyTo: null,
    });
  });

  it("sends only to the signed-in user, even with a contact chosen", async () => {
    findContact.mockResolvedValue({
      email: "customer@example.com",
      firstName: "Ada",
      lastName: null,
      attributes: { plan: "Gold" },
    });

    await expect(
      service.sendTest({ ...request, contactId: "c1" }),
    ).resolves.toEqual({ sentTo: user.email });

    expect(findContact).toHaveBeenCalledWith("w1", "c1");
    expect(deliver).toHaveBeenCalledTimes(1);
    const sent = deliver.mock.calls[0]![0];
    expect(sent).toMatchObject({
      to: user.email,
      subject: "[Test] Hi Ada",
      from: { name: "Acme", email: "news@acme.test" },
      headers: { "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    expect(sent.headers["List-Unsubscribe"]).toMatch(
      /^<http.+\/api\/unsubscribe\/one-click\/test>$/,
    );
    expect(sent.html).toContain("For Ada Gold");
    expect(sent.html).toContain('href="https://shop.test/sale"');
    expect(sent.html).toContain("/u/test");
    expect(sent.html).not.toContain('width="1" height="1"');
    expect(sent.text).toContain("1 Real Street");
  });

  it("uses sample values and applies overrides", async () => {
    await service.sendTest({
      ...request,
      subject: "Sale",
      fromName: "Shop",
      replyTo: "help@acme.test",
      physicalAddress: { ...address, streetLine1: "2 Other Road" },
    });

    const sent = deliver.mock.calls[0]![0];
    expect(sent).toMatchObject({
      to: user.email,
      subject: "[Test] Sale",
      from: { name: "Shop", email: "news@acme.test" },
      replyTo: "help@acme.test",
    });
    expect(sent.html).toContain("For Alex");
    expect(sent.text).toContain("2 Other Road");
  });

  it("asks for a postal address when there is none", async () => {
    where.mockResolvedValue([{ name: "Acme", physicalAddress: null }]);

    await expect(service.sendTest(request)).rejects.toThrow(
      BadRequestException,
    );
    expect(deliver).not.toHaveBeenCalled();
  });

  it("sends the sample to the signed-in user and reports provider errors", async () => {
    await service.sendSample("w1", "p1", user);
    expect(deliver.mock.calls[0]![0]).toMatchObject({
      to: user.email,
      subject: expect.stringMatching(/^\[Test\] /) as string,
    });

    deliver.mockRejectedValue(new SendProviderError("Domain not verified"));
    await expect(service.sendSample("w1", "p1", user)).rejects.toEqual(
      new BadRequestException("Domain not verified"),
    );
  });
});
