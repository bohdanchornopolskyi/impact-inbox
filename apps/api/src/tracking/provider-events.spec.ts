import { createHmac } from "node:crypto";
import {
  isMailchimpSignature,
  isResendSignature,
  parseMailchimpEvents,
  parseResendEvents,
} from "./provider-events";

const secretBytes = Buffer.from("resend-webhook-secret");
const resend = {
  apiKey: "re_test",
  webhookSecret: `whsec_${secretBytes.toString("base64")}`,
};
const created = "2026-11-22T23:41:12.126Z";

function signResend(body: string, sentAt = Date.now()) {
  const id = "msg_1";
  const timestamp = String(Math.floor(sentAt / 1000));
  const signature = createHmac("sha256", secretBytes)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  return { id, timestamp, signature: `v1,${signature}` };
}

const resendBody = (type: string, data: object = {}) =>
  JSON.stringify({
    type,
    created_at: created,
    data: { email_id: "message-1", ...data },
  });

describe("Resend webhooks", () => {
  const body = resendBody("email.delivered");

  it("accepts a signed body, also next to an older signature", () => {
    const headers = signResend(body);
    expect(isResendSignature(resend, body, headers)).toBe(true);
    const signature = `v1,b2xk ${headers.signature}`;
    expect(isResendSignature(resend, body, { ...headers, signature })).toBe(
      true,
    );
  });

  it("refuses a changed body, id, signature, secret or old timestamp", () => {
    const headers = signResend(body);
    const minutes = 60_000;
    expect(isResendSignature(resend, `${body} `, headers)).toBe(false);
    expect(isResendSignature(resend, body, { ...headers, id: "2" })).toBe(
      false,
    );
    expect(
      isResendSignature(resend, body, { ...headers, signature: "" }),
    ).toBe(false);
    expect(isResendSignature({ apiKey: "re_test" }, body, headers)).toBe(
      false,
    );
    expect(
      isResendSignature({ ...resend, webhookSecret: "%" }, body, headers),
    ).toBe(false);
    for (const offset of [-6, 6]) {
      const stale = signResend(body, Date.now() + offset * minutes);
      expect(isResendSignature(resend, body, stale)).toBe(false);
    }
  });

  it.each([
    ["email.delivered", {}, { type: "delivered" }],
    ["email.opened", {}, { type: "opened" }],
    [
      "email.clicked",
      { click: { link: "https://a.test" } },
      { type: "clicked", link: "https://a.test" },
    ],
    [
      "email.bounced",
      { bounce: { type: "Permanent" } },
      { type: "bounced", bounceType: "hard" },
    ],
    [
      "email.bounced",
      { bounce: { type: "Transient" } },
      { type: "bounced", bounceType: "soft" },
    ],
    [
      "email.bounced",
      { bounce: { type: "Undetermined" } },
      { type: "bounced", bounceType: "soft" },
    ],
    ["email.suppressed", {}, { type: "bounced", bounceType: "hard" }],
    ["email.complained", {}, { type: "complained" }],
  ])("maps %s %j", (type, data, expected) => {
    const [event, ...rest] = parseResendEvents(resendBody(type, data));
    expect(rest).toEqual([]);
    expect(event).toMatchObject({
      ...expected,
      messageId: "message-1",
      occurredAt: new Date(created),
    });
  });

  it("ignores other events and refuses broken JSON", () => {
    expect(parseResendEvents(resendBody("email.sent"))).toEqual([]);
    expect(parseResendEvents('{"type":"domain.updated"}')).toEqual([]);
    expect(() => parseResendEvents("{")).toThrow("Invalid webhook body");
  });
});

describe("Mailchimp webhooks", () => {
  const url = "https://api.test/api/webhooks/mailchimp";
  const credentials = { apiKey: "key", webhookKey: "hook-key" };
  const formOf = (events: unknown) =>
    new URLSearchParams({ mandrill_events: JSON.stringify(events) });
  const sign = (text: string) =>
    createHmac("sha1", "hook-key").update(text).digest("base64");

  it("signs the URL and the sorted form fields", () => {
    const form = new URLSearchParams("b=2&a=1");
    const signature = sign(`${url}a1b2`);
    expect(isMailchimpSignature(credentials, url, form, signature)).toBe(true);
    expect(
      isMailchimpSignature(credentials, `${url}/`, form, signature),
    ).toBe(false);
    form.set("a", "3");
    expect(isMailchimpSignature(credentials, url, form, signature)).toBe(
      false,
    );
    expect(isMailchimpSignature({ apiKey: "key" }, url, form, "")).toBe(false);
  });

  it("maps a batch and skips what it doesn't know", () => {
    const names = [
      "delivered",
      "open",
      "click",
      "hard_bounce",
      "soft_bounce",
      "spam",
      "send",
      "deferral",
      "reject",
      "unsub",
    ];
    const events = parseMailchimpEvents(
      formOf([
        ...names.map((event) => ({ _id: "abc", event, ts: 1365109999 })),
        { type: "blacklist", action: "add" },
        { _id: "bad\0id", event: "open", ts: 1 },
      ]),
    );
    expect(
      events.map(({ type, bounceType }) => bounceType ?? type),
    ).toEqual(["delivered", "opened", "clicked", "hard", "soft", "complained"]);
    expect(events[0]).toMatchObject({
      messageId: "abc",
      occurredAt: new Date(1365109999000),
    });
  });

  it("accepts the empty test batch and refuses other bodies", () => {
    expect(parseMailchimpEvents(formOf([]))).toEqual([]);
    for (const form of [formOf({}), new URLSearchParams("a=1")]) {
      expect(() => parseMailchimpEvents(form)).toThrow("Invalid webhook body");
    }
  });
});
