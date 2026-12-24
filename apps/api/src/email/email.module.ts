import { Module } from "@nestjs/common";
import { EmailService } from "./email.service";
import {
  createSystemEmailDelivererFromEnv,
  SYSTEM_EMAIL_DELIVERER,
} from "./system-email-deliverer";

@Module({
  providers: [
    {
      provide: SYSTEM_EMAIL_DELIVERER,
      useFactory: createSystemEmailDelivererFromEnv,
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
