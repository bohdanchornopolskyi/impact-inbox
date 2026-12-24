import { Logger, ServiceUnavailableException } from "@nestjs/common";
import { Resend } from "resend";

export type SystemEmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export interface SystemEmailDeliverer {
  deliver(message: SystemEmailMessage): Promise<void>;
}

export const SYSTEM_EMAIL_DELIVERER = Symbol("SYSTEM_EMAIL_DELIVERER");

export class ResendDeliverer implements SystemEmailDeliverer {
  private readonly logger = new Logger(ResendDeliverer.name);

  constructor(
    private readonly resend: Pick<Resend, "emails">,
    private readonly from: string,
  ) {}

  async deliver({ to, subject, html, text }: SystemEmailMessage): Promise<void> {
    // Resend reports API and network failures in `error` instead of throwing.
    const { error } = await this.resend.emails.send({
      from: this.from,
      to,
      subject,
      html,
      text,
    });

    if (error) {
      this.logger.error(
        `Resend rejected "${subject}": ${error.name} (${error.statusCode}): ${error.message}`,
      );
      throw new ServiceUnavailableException(
        "The email could not be sent. Try again later.",
      );
    }
  }
}

export class LogDeliverer implements SystemEmailDeliverer {
  private readonly logger = new Logger(LogDeliverer.name);

  deliver({ to, text }: SystemEmailMessage): Promise<void> {
    this.logger.log(`Email for ${to}: ${text}`);
    return Promise.resolve();
  }
}

export function createSystemEmailDelivererFromEnv(): SystemEmailDeliverer {
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (!apiKey) {
    return new LogDeliverer();
  }

  return new ResendDeliverer(
    new Resend(apiKey),
    process.env.EMAIL_FROM ?? "Impact Inbox <onboarding@resend.dev>",
  );
}
