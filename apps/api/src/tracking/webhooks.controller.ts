import {
  BadRequestException,
  Controller,
  Head,
  Headers,
  HttpCode,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { Public } from "src/auth/decorators/public.decorator";
import { getApiOrigin } from "src/common/api-origin";
import {
  isMailchimpSignature,
  isResendSignature,
  parseMailchimpEvents,
  parseResendEvents,
} from "src/tracking/provider-events";
import { WebhooksService } from "src/tracking/webhooks.service";

function rawBody({ body }: Request): string {
  if (!Buffer.isBuffer(body)) {
    throw new BadRequestException("Invalid webhook body");
  }
  return body.toString("utf8");
}

@Public()
@Controller("webhooks")
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post("resend")
  @HttpCode(200)
  async resend(
    @Req() request: Request,
    @Headers("svix-id") id = "",
    @Headers("svix-timestamp") timestamp = "",
    @Headers("svix-signature") signature = "",
  ): Promise<{ received: true }> {
    const body = rawBody(request);
    await this.webhooksService.receive(
      "resend",
      parseResendEvents(body),
      ({ type, credentials }) =>
        type === "resend" &&
        isResendSignature(credentials, body, { id, timestamp, signature }),
    );
    return { received: true };
  }

  // Mailchimp checks that the address exists before it saves a webhook.
  @Head("mailchimp")
  check(): void {}

  @Post("mailchimp")
  @HttpCode(200)
  async mailchimp(
    @Req() request: Request,
    @Headers("x-mandrill-signature") signature = "",
  ): Promise<{ received: true }> {
    const form = new URLSearchParams(rawBody(request));
    const webhookUrl = `${getApiOrigin()}/api/webhooks/mailchimp`;
    await this.webhooksService.receive(
      "mailchimp",
      parseMailchimpEvents(form),
      ({ type, credentials }) =>
        type === "mailchimp" &&
        isMailchimpSignature(credentials, webhookUrl, form, signature),
    );
    return { received: true };
  }
}
