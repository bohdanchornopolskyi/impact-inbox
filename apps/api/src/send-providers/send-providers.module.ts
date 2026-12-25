import { Module } from "@nestjs/common";
import { ContactsModule } from "src/contacts/contacts.module";
import { SendProvidersController } from "src/send-providers/send-providers.controller";
import { SendProvidersService } from "src/send-providers/send-providers.service";
import { TemplateTestSendController } from "src/send-providers/template-test-send.controller";
import { TestSendService } from "src/send-providers/test-send.service";
import { TemplatesModule } from "src/templates/templates.module";
import { WorkspacesModule } from "src/workspaces/workspaces.module";

@Module({
  imports: [WorkspacesModule, TemplatesModule, ContactsModule],
  controllers: [SendProvidersController, TemplateTestSendController],
  providers: [SendProvidersService, TestSendService],
  exports: [SendProvidersService, TestSendService],
})
export class SendProvidersModule {}
