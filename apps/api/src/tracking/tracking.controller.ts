import {
  Controller,
  Get,
  Header,
  Logger,
  NotFoundException,
  Param,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Public } from "src/auth/decorators/public.decorator";
import {
  EmailEventsService,
  type NewEmailEvent,
} from "src/tracking/email-events.service";
import { isValidOpen, readClickUrl } from "src/tracking/tracking-links";

const PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

@Public()
@Controller("t")
export class TrackingController {
  private readonly logger = new Logger(TrackingController.name);

  constructor(private readonly emailEventsService: EmailEventsService) {}

  @Get("c/:recipientSendId/:signature/:url")
  @Header("Cache-Control", "no-store")
  click(
    @Param("recipientSendId") recipientSendId: string,
    @Param("signature") signature: string,
    @Param("url") encodedUrl: string,
    @Req() request: Request,
    @Res() response: Response,
  ): void {
    const url = readClickUrl(recipientSendId, signature, encodedUrl);
    if (!url) {
      throw new NotFoundException("This link is not valid");
    }
    response.redirect(302, new URL(url).href);
    this.record(request, { recipientSendId, type: "clicked", url });
  }

  @Get("o/:recipientSendId/:signature")
  @Header("Cache-Control", "no-store")
  open(
    @Param("recipientSendId") recipientSendId: string,
    @Param("signature") signature: string,
    @Req() request: Request,
    @Res() response: Response,
  ): void {
    let isValid = false;
    try {
      isValid = isValidOpen(recipientSendId, signature);
    } catch (error) {
      this.logger.warn(`Could not check an open: ${String(error)}`);
    }
    response.type("gif").send(PIXEL);
    if (isValid) {
      this.record(request, { recipientSendId, type: "opened" });
    }
  }

  /** Runs after the response, so a slow or broken database never holds up the reader. */
  private record(
    { method }: Request,
    event: Pick<NewEmailEvent, "recipientSendId" | "type" | "url">,
  ): void {
    // Express sends HEAD requests here too, and those come from link checkers.
    if (method === "HEAD") {
      return;
    }
    this.emailEventsService
      .record([{ ...event, source: "platform", occurredAt: new Date() }])
      .catch((error: unknown) =>
        this.logger.warn(
          `Could not record ${event.type} for ${event.recipientSendId}: ${String(error)}`,
        ),
      );
  }
}
