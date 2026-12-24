import { EmailService } from "./email.service";
import type { SystemEmailMessage } from "./system-email-deliverer";

describe("EmailService", () => {
  const deliver = jest.fn<Promise<void>, [SystemEmailMessage]>();
  const service = new EmailService({ deliver });

  beforeEach(() => {
    deliver.mockReset().mockResolvedValue(undefined);
  });

  it.each([
    [
      "/verify-email?token=a%26b",
      () => service.sendVerificationEmail("ada@example.com", "a&b"),
    ],
    [
      "/reset-password?token=a%26b",
      () => service.sendPasswordResetEmail("ada@example.com", "a&b"),
    ],
    [
      "/confirm-subscription?token=a%26b",
      () => service.sendDoubleOptInEmail("ada@example.com", "a&b", "News"),
    ],
    [
      "/accept-invite?token=a%26b",
      () => service.sendInviteEmail("ada@example.com", "a&b"),
    ],
  ])("puts %s in both bodies", async (link, send) => {
    await send();

    const message = deliver.mock.calls[0]![0];
    expect(message.to).toBe("ada@example.com");
    expect(message.text).toContain(link);
    expect(message.html).toContain(link);
  });

  it("escapes the list name in HTML only", async () => {
    const listName = `<img src="x"> & 'co'`;

    await service.sendDoubleOptInEmail("ada@example.com", "token", listName);

    const message = deliver.mock.calls[0]![0];
    expect(message.html).toContain(
      "&lt;img src=&quot;x&quot;&gt; &amp; &#39;co&#39;",
    );
    expect(message.html).not.toContain("<img");
    expect(message.subject).toContain(listName);
    expect(message.text).toContain(listName);
  });
});
