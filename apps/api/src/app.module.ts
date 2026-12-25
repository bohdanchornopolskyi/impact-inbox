import { Module } from "@nestjs/common";
import { OrganizationsModule } from "src/organizations/organizations.module";
import { AnalyticsModule } from "src/analytics/analytics.module";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { UsersModule } from "./users/users.module";
import { AccountsModule } from "./accounts/accounts.module";
import { AuthModule } from "./auth/auth.module";
import { WorkspacesModule } from "src/workspaces/workspaces.module";
import { TemplatesModule } from "src/templates/templates.module";
import { CampaignsModule } from "src/campaigns/campaigns.module";
import { ContactsModule } from "src/contacts/contacts.module";
import { DatabaseModule } from "src/database/database.module";
import { InvitesModule } from "src/invites/invites.module";
import { InviteAcceptModule } from "src/invites/invite-accept.module";
import { NewslettersModule } from "src/newsletters/newsletters.module";
import { OverviewModule } from "src/overview/overview.module";
import { SendProvidersModule } from "src/send-providers/send-providers.module";
import { StorageModule } from "src/storage/storage.module";
import { TrackingModule } from "src/tracking/tracking.module";
import { UnsubscribeModule } from "src/unsubscribe/unsubscribe.module";

@Module({
  imports: [
    DatabaseModule,
    OrganizationsModule,
    UsersModule,
    AccountsModule,
    WorkspacesModule,
    TemplatesModule,
    ContactsModule,
    CampaignsModule,
    AnalyticsModule,
    NewslettersModule,
    OverviewModule,
    InvitesModule,
    InviteAcceptModule,
    SendProvidersModule,
    StorageModule,
    TrackingModule,
    UnsubscribeModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
