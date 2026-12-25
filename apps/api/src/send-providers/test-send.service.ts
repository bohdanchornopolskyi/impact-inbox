import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { workspaces, type Database } from "@repo/db";
import {
  prepareMarketingEmail,
  type PreparedMarketingEmail,
} from "@repo/email-renderer";
import {
  formatPhysicalAddress,
  TEST_UNSUBSCRIBE_TOKEN,
  type MergeTagValues,
  type PhysicalAddressData,
  type TemplateContentData,
  type TestSendResultData,
  type UserProfileData,
} from "@repo/shared";
import { ContactsService } from "src/contacts/contacts.service";
import { DATABASE_TOKEN } from "src/database/database.constants";
import {
  contactMergeValues,
  overrideSender,
  unsubscribeLinks,
  type SenderOverrides,
} from "src/send-providers/marketing-message";
import { SendProviderError } from "src/send-providers/send-provider";
import {
  SendProvidersService,
  type ProviderForSending,
} from "src/send-providers/send-providers.service";

const SUBJECT_PREFIX = "[Test] ";

export type TestSendRequest = SenderOverrides & {
  workspaceId: string;
  /** The signed-in user. Test sends only ever go to their address. */
  user: Pick<UserProfileData, "email">;
  content: TemplateContentData;
  sendProviderId: string | null;
  contactId?: string;
  /** Null or omitted falls back to the template subject. */
  subject?: string | null;
  /** Null or omitted falls back to the workspace address. */
  physicalAddress?: PhysicalAddressData;
};

type Message = {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
};

@Injectable()
export class TestSendService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly sendProvidersService: SendProvidersService,
    private readonly contactsService: ContactsService,
  ) {}

  /** Sends a short fixed email to check that a provider works. */
  async sendSample(
    workspaceId: string,
    sendProviderId: string,
    user: Pick<UserProfileData, "email">,
  ): Promise<TestSendResultData> {
    const sender = await this.sendProvidersService.getForSending(
      workspaceId,
      sendProviderId,
    );

    return this.deliver(sender, user, {
      subject: "Your send provider works",
      html: "<p>Impact Inbox sent this email through your send provider. It is ready to use.</p>",
      text: "Impact Inbox sent this email through your send provider. It is ready to use.",
      headers: {},
    });
  }

  /** Sends template content the way a campaign would, without tracking. */
  async sendTest({
    workspaceId,
    user,
    content,
    sendProviderId,
    contactId,
    subject,
    physicalAddress,
    ...senderOverrides
  }: TestSendRequest): Promise<TestSendResultData> {
    const [workspace] = await this.db
      .select({
        name: workspaces.name,
        physicalAddress: workspaces.physicalAddress,
      })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId));

    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }

    const sender = await this.sendProvidersService.getForSending(
      workspaceId,
      sendProviderId,
    );
    const contactValues = await this.contactValues(
      workspaceId,
      contactId,
      user.email,
    );
    const email = await this.prepare(
      content,
      formatPhysicalAddress(physicalAddress ?? workspace.physicalAddress),
    );

    const { unsubscribeUrl, unsubscribeHeaders } = unsubscribeLinks(
      TEST_UNSUBSCRIBE_TOKEN,
    );
    const message = email.forRecipient({
      subject: subject || content.settings.subject || "No subject",
      values: {
        ...contactValues,
        listName: "Your list",
        workspaceName: workspace.name,
        currentYear: String(new Date().getFullYear()),
        unsubscribeUrl,
      },
    });

    return this.deliver(overrideSender(sender, senderOverrides), user, {
      ...message,
      headers: unsubscribeHeaders,
    });
  }

  private async contactValues(
    workspaceId: string,
    contactId: string | undefined,
    userEmail: string,
  ): Promise<MergeTagValues> {
    if (!contactId) {
      return { firstName: "Alex", lastName: "Morgan", email: userEmail };
    }

    return contactMergeValues(
      await this.contactsService.findContact(workspaceId, contactId),
    );
  }

  private async prepare(
    content: TemplateContentData,
    physicalAddress: string,
  ): Promise<PreparedMarketingEmail> {
    try {
      return await prepareMarketingEmail(content, { physicalAddress });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "Template rendering failed",
      );
    }
  }

  private async deliver(
    { provider, from, replyTo }: ProviderForSending,
    { email }: Pick<UserProfileData, "email">,
    message: Message,
  ): Promise<TestSendResultData> {
    try {
      await provider.deliver({
        ...message,
        subject: `${SUBJECT_PREFIX}${message.subject}`,
        from,
        replyTo,
        to: email,
        idempotencyKey: `test-${randomUUID()}`,
      });
    } catch (error) {
      if (error instanceof SendProviderError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }

    return { sentTo: email };
  }
}
