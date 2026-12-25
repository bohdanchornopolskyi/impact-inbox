import { Logger } from "@nestjs/common";
import { EmailVerificationService } from "./email-verification.service";

describe("EmailVerificationService when delivery fails", () => {
  const service = new EmailVerificationService(
    { createToken: jest.fn().mockResolvedValue({ token: "token" }) } as never,
    {
      sendVerificationEmail: jest.fn().mockRejectedValue(new Error("down")),
    } as never,
  );

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("logs and resolves after the account is committed", async () => {
    const error = jest.spyOn(Logger.prototype, "error").mockImplementation();

    await expect(
      service.dispatchVerificationEmail("ada@example.com", "token"),
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });

  it("reports the failure when the user asks for a resend", async () => {
    await expect(
      service.resendVerification({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        emailVerifiedAt: null,
      }),
    ).rejects.toThrow("down");
  });
});
