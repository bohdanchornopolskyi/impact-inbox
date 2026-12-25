import { MailchimpProvider } from "./mailchimp-provider";
import { ResendProvider } from "./resend-provider";
import { SendProviderError, type DeliverInput } from "./send-provider";

const apiKey = "secret-api-key";
const input: DeliverInput = {
  from: { name: 'Acme "News"', email: "news@acme.test" },
  replyTo: "reply@acme.test",
  to: "ada@example.com",
  subject: "Hello",
  html: "<p>Hi</p>",
  text: "Hi",
  headers: { "List-Unsubscribe": "<https://app.test/u/1>" },
  idempotencyKey: "key-1",
};

describe("ResendProvider", () => {
  const send = jest.fn();
  const provider = new ResendProvider({ apiKey }, {
    emails: { send },
  } as never);

  it("sends headers and the idempotency key", async () => {
    send.mockResolvedValue({ data: { id: "re-1" }, error: null });

    await expect(provider.deliver(input)).resolves.toEqual({
      providerMessageId: "re-1",
    });
    expect(send).toHaveBeenCalledWith(
      {
        from: '"Acme \\"News\\"" <news@acme.test>',
        to: input.to,
        replyTo: input.replyTo,
        subject: input.subject,
        html: input.html,
        text: input.text,
        headers: input.headers,
      },
      { idempotencyKey: "key-1" },
    );
  });

  it("throws the returned error without the API key", async () => {
    send.mockResolvedValue({
      data: null,
      error: { message: `Key ${apiKey} is not allowed` },
    });

    await expect(provider.deliver(input)).rejects.toEqual(
      new SendProviderError(
        "Resend could not send the email: Key [hidden] is not allowed",
      ),
    );
  });
});

describe("ResendProvider rate limits", () => {
  it.each([
    ["rate_limit_exceeded", true],
    ["daily_quota_exceeded", false],
    ["application_error", false],
  ])("reports Resend %s as rateLimited: %s", async (name, rateLimited) => {
    const send = jest
      .fn()
      .mockResolvedValue({ data: null, error: { name, message: "No" } });
    const provider = new ResendProvider({ apiKey }, {
      emails: { send },
    } as never);
    await expect(provider.deliver(input)).rejects.toMatchObject({
      rateLimited,
    });
  });
});

describe("MailchimpProvider", () => {
  const provider = new MailchimpProvider({ apiKey });
  const fetchMock = jest.spyOn(globalThis, "fetch");

  afterAll(() => fetchMock.mockRestore());

  function respond(body: unknown, status = 200) {
    fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
  }

  it("sends headers and reply-to", async () => {
    respond([{ _id: "mc-1", status: "sent", email: input.to }]);

    await expect(provider.deliver(input)).resolves.toEqual({
      providerMessageId: "mc-1",
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://mandrillapp.com/api/1.4/messages/send");
    expect(init!.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init!.body as string)).toMatchObject({
      key: apiKey,
      message: {
        to: [{ email: input.to }],
        headers: { ...input.headers, "Reply-To": input.replyTo },
        track_opens: false,
        track_clicks: false,
      },
    });
  });

  it.each([
    [
      [{ _id: "1", status: "rejected", reject_reason: "hard-bounce" }],
      200,
      "hard-bounce",
    ],
    [[{ _id: "1", status: "invalid" }], 200, "invalid"],
    [[], 200, "unexpected response"],
    [
      { status: "error", message: `Invalid key ${apiKey}` },
      401,
      "Invalid key [hidden]",
    ],
    [{}, 500, "error 500"],
  ])("fails on %j", async (body, status, message) => {
    respond(body, status);

    const error = await provider
      .deliver(input)
      .catch((reason: Error) => reason);

    expect(error).toBeInstanceOf(SendProviderError);
    expect((error as Error).message).toContain(message);
    expect((error as Error).message).not.toContain(apiKey);
  });

  it.each([
    [429, true],
    [500, false],
  ])("reports status %i as rateLimited: %s", async (status, rateLimited) => {
    respond({}, status);
    await expect(provider.deliver(input)).rejects.toMatchObject({
      rateLimited,
    });
  });

  it("fails safely when the request does", async () => {
    fetchMock.mockRejectedValueOnce(new Error(`timeout ${apiKey}`));

    await expect(provider.deliver(input)).rejects.toThrow(
      "Could not reach Mailchimp",
    );
  });
});
