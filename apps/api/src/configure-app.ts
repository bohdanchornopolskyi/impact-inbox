import { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { IncomingMessage } from "node:http";
import { ZodValidationPipe } from "nestjs-zod";
import { HttpExceptionFilter } from "src/common/filters/http-exception.filter";
import { ResponseInterceptor } from "src/common/interceptors/response.interceptor";

function getWebOrigin(): string {
  return process.env.WEB_ORIGIN ?? "http://localhost:3000";
}

// Mailchimp sends up to 1,000 events in one request, Resend sends one.
const WEBHOOK_BODY_LIMITS = {
  "/api/webhooks/resend": "256kb",
  "/api/webhooks/mailchimp": "10mb",
};

/** Signatures cover the exact bytes, so these routes skip the JSON and form parsers. */
function keepRawWebhookBodies(app: INestApplication): void {
  for (const [path, limit] of Object.entries(WEBHOOK_BODY_LIMITS)) {
    (app as NestExpressApplication).useBodyParser("raw", {
      type: ({ url }: IncomingMessage) => url?.startsWith(path) ?? false,
      limit,
      inflate: false,
    });
  }
}

export function configureApp(app: INestApplication): void {
  keepRawWebhookBodies(app);
  app.setGlobalPrefix("api");
  app.enableCors({
    origin: getWebOrigin(),
    credentials: true,
  });
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());
}
