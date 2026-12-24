import { Inject, Injectable } from "@nestjs/common";
import { themeColor } from "@repo/shared";
import {
  SYSTEM_EMAIL_DELIVERER,
  type SystemEmailDeliverer,
} from "./system-email-deliverer";

const buttonBackground = themeColor("--color-brand-500");
const buttonText = themeColor("--color-neutral-0");

function getWebOrigin(): string {
  return process.env.WEB_ORIGIN ?? "http://localhost:3000";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

@Injectable()
export class EmailService {
  constructor(
    @Inject(SYSTEM_EMAIL_DELIVERER)
    private readonly deliverer: SystemEmailDeliverer,
  ) {}

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    const verifyUrl = `${getWebOrigin()}/verify-email?token=${encodeURIComponent(token)}`;

    await this.deliverer.deliver({
      to: email,
      subject: "Verify your email",
      html: this.buildVerificationHtml(verifyUrl),
      text: `Verify your email address: ${verifyUrl}`,
    });
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const resetUrl = `${getWebOrigin()}/reset-password?token=${encodeURIComponent(token)}`;

    await this.deliverer.deliver({
      to: email,
      subject: "Reset your password",
      html: this.buildPasswordResetHtml(resetUrl),
      text: `Reset your password: ${resetUrl}`,
    });
  }

  async sendDoubleOptInEmail(
    email: string,
    token: string,
    listName: string,
  ): Promise<void> {
    const confirmUrl = `${getWebOrigin()}/confirm-subscription?token=${encodeURIComponent(token)}`;

    await this.deliverer.deliver({
      to: email,
      subject: `Confirm your subscription to ${listName}`,
      html: this.buildDoubleOptInHtml(confirmUrl, listName),
      text: `Confirm your subscription to ${listName}: ${confirmUrl}`,
    });
  }

  async sendInviteEmail(email: string, token: string): Promise<void> {
    const acceptUrl = `${getWebOrigin()}/accept-invite?token=${encodeURIComponent(token)}`;

    await this.deliverer.deliver({
      to: email,
      subject: "You've been invited to Impact Inbox",
      html: this.buildInviteHtml(acceptUrl),
      text: `Accept your invite: ${acceptUrl}`,
    });
  }

  private buildVerificationHtml(verifyUrl: string): string {
    return `
      <div style="font-family:Geist,-apple-system,BlinkMacSystemFont,sans-serif;color:#18181b;line-height:1.5;">
        <h1 style="font-size:21px;font-weight:600;margin:0 0 12px;">Verify your email</h1>
        <p style="font-size:13px;color:#52525b;margin:0 0 20px;">
          Confirm your email address to finish setting up your Impact Inbox account.
        </p>
        <a href="${verifyUrl}" style="display:inline-block;padding:10px 16px;background:${buttonBackground};color:${buttonText};text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
          Verify email
        </a>
        <p style="font-size:12px;color:#71717a;margin:20px 0 0;">
          If you did not create an account, you can ignore this email.
        </p>
      </div>
    `.trim();
  }

  private buildPasswordResetHtml(resetUrl: string): string {
    return `
      <div style="font-family:Geist,-apple-system,BlinkMacSystemFont,sans-serif;color:#18181b;line-height:1.5;">
        <h1 style="font-size:21px;font-weight:600;margin:0 0 12px;">Reset your password</h1>
        <p style="font-size:13px;color:#52525b;margin:0 0 20px;">
          Use the link below to choose a new password for your Impact Inbox account.
        </p>
        <a href="${resetUrl}" style="display:inline-block;padding:10px 16px;background:${buttonBackground};color:${buttonText};text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
          Reset password
        </a>
        <p style="font-size:12px;color:#71717a;margin:20px 0 0;">
          If you did not request a reset, you can ignore this email.
        </p>
      </div>
    `.trim();
  }

  private buildDoubleOptInHtml(confirmUrl: string, listName: string): string {
    return `
      <div style="font-family:Geist,-apple-system,BlinkMacSystemFont,sans-serif;color:#18181b;line-height:1.5;">
        <h1 style="font-size:21px;font-weight:600;margin:0 0 12px;">Confirm your subscription</h1>
        <p style="font-size:13px;color:#52525b;margin:0 0 20px;">
          Please confirm that you want to receive emails from the list <strong>${escapeHtml(listName)}</strong>.
        </p>
        <a href="${confirmUrl}" style="display:inline-block;padding:10px 16px;background:${buttonBackground};color:${buttonText};text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
          Confirm subscription
        </a>
        <p style="font-size:12px;color:#71717a;margin:20px 0 0;">
          If you did not request this, you can ignore this email.
        </p>
      </div>
    `.trim();
  }

  private buildInviteHtml(acceptUrl: string): string {
    return `
      <div style="font-family:Geist,-apple-system,BlinkMacSystemFont,sans-serif;color:#18181b;line-height:1.5;">
        <h1 style="font-size:21px;font-weight:600;margin:0 0 12px;">You're invited</h1>
        <p style="font-size:13px;color:#52525b;margin:0 0 20px;">
          You've been invited to join a team on Impact Inbox. Accept the invite to get started.
        </p>
        <a href="${acceptUrl}" style="display:inline-block;padding:10px 16px;background:${buttonBackground};color:${buttonText};text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
          Accept invite
        </a>
        <p style="font-size:12px;color:#71717a;margin:20px 0 0;">
          If you were not expecting this invite, you can ignore this email.
        </p>
      </div>
    `.trim();
  }
}
