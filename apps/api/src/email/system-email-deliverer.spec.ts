import { Logger, ServiceUnavailableException } from "@nestjs/common";
import {
  createSystemEmailDelivererFromEnv,
  LogDeliverer,
  ResendDeliverer,
} from "./system-email-deliverer";

const message = {
  to: "ada@example.com",
  subject: "Verify your email",
  html: "<p>Verify</p>",
  text: "Verify your email address: http://localhost:3000/verify-email?token=abc",
};

describe("system email deliverers", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it.each([undefined, "", "  "])("logs when RESEND_API_KEY is %p", (key) => {
    delete process.env.RESEND_API_KEY;
    if (key !== undefined) {
      process.env.RESEND_API_KEY = key;
    }

    expect(createSystemEmailDelivererFromEnv()).toBeInstanceOf(LogDeliverer);
  });

  it("uses Resend when RESEND_API_KEY is set", () => {
    process.env.RESEND_API_KEY = "re_fake";

    expect(createSystemEmailDelivererFromEnv()).toBeInstanceOf(ResendDeliverer);
  });

  it("shows the action link in log mode", async () => {
    const log = jest.spyOn(Logger.prototype, "log").mockImplementation();

    await new LogDeliverer().deliver(message);

    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("http://localhost:3000/verify-email?token=abc"),
    );
  });

  it("sends the message through Resend", async () => {
    const send = jest.fn().mockResolvedValue({ data: { id: "1" }, error: null });

    await new ResendDeliverer(
      { emails: { send } } as never,
      "from@example.com",
    ).deliver(message);

    expect(send).toHaveBeenCalledWith({ from: "from@example.com", ...message });
  });

  it("throws when Resend returns an error", async () => {
    jest.spyOn(Logger.prototype, "error").mockImplementation();
    const send = jest.fn().mockResolvedValue({
      data: null,
      error: { name: "rate_limit_exceeded", statusCode: 429, message: "Slow" },
    });

    await expect(
      new ResendDeliverer(
        { emails: { send } } as never,
        "from@example.com",
      ).deliver(message),
    ).rejects.toThrow(ServiceUnavailableException);
  });
});
