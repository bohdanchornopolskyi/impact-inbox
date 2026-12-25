import { Inject, Injectable } from "@nestjs/common";
import { themeColor } from "@repo/shared";
import { getWebOrigin } from "src/common/origins";
import {
  SYSTEM_EMAIL_DELIVERER,
  type SystemEmailDeliverer,
} from "./system-email-deliverer";

const buttonBackground = themeColor("--color-brand-500");
const buttonText = themeColor("--color-neutral-0");

/** `body` is inserted as HTML, so escape anything a user typed. */
function buildHtml(content: {
  title: string;
  body: string;
  button: string;
  url: string;
  footer: string;
}): string {
  return `
      <div style="font-family:Geist,-apple-system,BlinkMacSystemFont,sans-serif;color:#18181b;line-height:1.5;">
        <h1 style="font-size:21px;font-weight:600;margin:0 0 12px;">${content.title}</h1>
        <p style="font-size:13px;color:#52525b;margin:0 0 20px;">
          ${content.body}
        </p>
        <a href="${content.url}" style="display:inline-block;padding:10px 16px;background:${buttonBackground};color:${buttonText};text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
          ${content.button}
        </a>
        <p style="font-size:12px;color:#71717a;margin:20px 0 0;">
          ${content.footer}
        </p>
      </div>
    `.trim();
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
      html: buildHtml({
        title: "Verify your email",
        body: "Confirm your email address to finish setting up your Impact Inbox account.",
        button: "Verify email",
        url: verifyUrl,
        footer: "If you did not create an account, you can ignore this email.",
      }),
      text: `Verify your email address: ${verifyUrl}`,
    });
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const resetUrl = `${getWebOrigin()}/reset-password?token=${encodeURIComponent(token)}`;

    await this.deliverer.deliver({
      to: email,
      subject: "Reset your password",
      html: buildHtml({
        title: "Reset your password",
        body: "Use the link below to choose a new password for your Impact Inbox account.",
        button: "Reset password",
        url: resetUrl,
        footer: "If you did not request a reset, you can ignore this email.",
      }),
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
      html: buildHtml({
        title: "Confirm your subscription",
        body: `Please confirm that you want to receive emails from the list <strong>${escapeHtml(listName)}</strong>.`,
        button: "Confirm subscription",
        url: confirmUrl,
        footer: "If you did not request this, you can ignore this email.",
      }),
      text: `Confirm your subscription to ${listName}: ${confirmUrl}`,
    });
  }

  async sendInviteEmail(email: string, token: string): Promise<void> {
    const acceptUrl = `${getWebOrigin()}/accept-invite?token=${encodeURIComponent(token)}`;

    await this.deliverer.deliver({
      to: email,
      subject: "You've been invited to Impact Inbox",
      html: buildHtml({
        title: "You're invited",
        body: "You've been invited to join a team on Impact Inbox. Accept the invite to get started.",
        button: "Accept invite",
        url: acceptUrl,
        footer:
          "If you were not expecting this invite, you can ignore this email.",
      }),
      text: `Accept your invite: ${acceptUrl}`,
    });
  }
}
