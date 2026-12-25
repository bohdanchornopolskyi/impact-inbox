import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { and, eq, lt, sql } from "drizzle-orm";
import {
  contactImports,
  contactLists,
  workspaces,
  type Database,
} from "@repo/db";
import {
  CONTACT_ATTRIBUTE_KEY_PATTERN,
  CONTACT_IMPORT_MAX_FILE_BYTES,
  CONTACT_IMPORT_SYNC_ROW_CAP,
  type ContactImportErrorData,
  type ContactImportJobData,
  type ExecuteImportInput,
  type ImportColumnMapping,
  type ImportPreviewResponseData,
} from "@repo/shared";
import { PlanLimitsService } from "src/billing/plan-limits.service";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { parseCsvBuffer, suggestColumnMapping } from "src/contacts/csv-parser";
import { ContactImportQueueService } from "src/contacts/contact-import-queue.service";
import { ContactsService } from "src/contacts/contacts.service";
import { ContactListsService } from "src/contacts/contact-lists.service";
import { ListMembersService } from "src/contacts/list-members.service";

const CHECKPOINT_ROWS = 50;
// A running import saves its progress far more often than this.
const INTERRUPTED_AFTER_MS = 5 * 60 * 1000;

/** Counts the rows in SQL, because loading them can mean megabytes on every poll. */
const importJobColumns = {
  id: contactImports.id,
  workspaceId: contactImports.workspaceId,
  listId: contactImports.listId,
  status: contactImports.status,
  rowCount: sql<number>`jsonb_array_length(${contactImports.parsedRows})`,
  processedCount: contactImports.processedCount,
  createdCount: contactImports.createdCount,
  updatedCount: contactImports.updatedCount,
  errors: contactImports.errorLog,
  createdAt: contactImports.createdAt,
  updatedAt: contactImports.updatedAt,
};

@Injectable()
export class ContactImportsService {
  private readonly logger = new Logger(ContactImportsService.name);

  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database,
    private readonly planLimitsService: PlanLimitsService,
    private readonly contactListsService: ContactListsService,
    private readonly contactsService: ContactsService,
    private readonly listMembersService: ListMembersService,
    private readonly importQueue: ContactImportQueueService,
  ) {}

  async previewImport(
    workspaceId: string,
    listId: string,
    userId: string,
    file: { buffer: Buffer; size: number },
  ): Promise<ImportPreviewResponseData> {
    await this.contactListsService.findList(workspaceId, listId);

    if (!file?.buffer?.length) {
      throw new BadRequestException("CSV file is required");
    }

    if (file.size > CONTACT_IMPORT_MAX_FILE_BYTES) {
      throw new BadRequestException("CSV file is too large");
    }

    const parsed = parseCsvBuffer(file.buffer);
    const suggested = suggestColumnMapping(parsed.headers);

    if (!suggested.email) {
      throw new BadRequestException("Could not detect an email column");
    }

    const suggestedMapping: ImportColumnMapping = {
      email: suggested.email,
      ...(suggested.firstName ? { firstName: suggested.firstName } : {}),
      ...(suggested.lastName ? { lastName: suggested.lastName } : {}),
    };

    const [job] = await this.db
      .insert(contactImports)
      .values({
        workspaceId,
        listId,
        createdByUserId: userId,
        status: "pending_confirmation",
        parsedRows: parsed.rows,
      })
      .returning({ id: contactImports.id });

    if (!job) {
      throw new BadRequestException("Import preview failed");
    }

    return {
      importId: job.id,
      headers: parsed.headers,
      sampleRows: parsed.rows.slice(0, 5),
      suggestedMapping,
      rowCount: parsed.rows.length,
    };
  }

  async executeImport(
    workspaceId: string,
    organizationId: string,
    importId: string,
    dto: ExecuteImportInput,
  ): Promise<ContactImportJobData> {
    const { status, rowCount } = await this.getImportJob(workspaceId, importId);

    if (status !== "pending_confirmation") {
      throw new BadRequestException("Import already executed");
    }

    await this.planLimitsService.assertCanImport(organizationId, rowCount);

    const [claimed] = await this.db
      .update(contactImports)
      .set({
        columnMapping: dto.columnMapping,
        status: "processing",
      })
      .where(
        and(
          eq(contactImports.id, importId),
          eq(contactImports.status, "pending_confirmation"),
        ),
      )
      .returning({ id: contactImports.id });

    if (!claimed) {
      throw new BadRequestException("Import already executed");
    }

    if (rowCount <= CONTACT_IMPORT_SYNC_ROW_CAP) {
      await this.processImport(importId);
      return this.getImportJob(workspaceId, importId);
    }

    try {
      await this.importQueue.add(importId);
    } catch (error) {
      await this.db
        .update(contactImports)
        .set({ status: "pending_confirmation" })
        .where(eq(contactImports.id, importId));
      throw error;
    }
    return this.getImportJob(workspaceId, importId);
  }

  async getImportJob(
    workspaceId: string,
    importId: string,
  ): Promise<ContactImportJobData> {
    const [job] = await this.db
      .select(importJobColumns)
      .from(contactImports)
      .where(
        and(
          eq(contactImports.id, importId),
          eq(contactImports.workspaceId, workspaceId),
        ),
      );

    if (!job) {
      throw new NotFoundException("Import not found");
    }

    return job;
  }

  /** The queue restarts its own jobs. This covers small imports and a queue that lost its data. */
  async requeueInterrupted(): Promise<void> {
    const interrupted = await this.db
      .select({ id: contactImports.id })
      .from(contactImports)
      .where(
        and(
          eq(contactImports.status, "processing"),
          lt(
            contactImports.updatedAt,
            new Date(Date.now() - INTERRUPTED_AFTER_MS),
          ),
        ),
      );

    for (const { id } of interrupted) {
      await this.importQueue.add(id);
    }
  }

  /** Safe to repeat: it carries on from the last saved progress. */
  async processImport(importId: string): Promise<void> {
    try {
      await this.runImport(importId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Import failed";
      this.logger.error(`Import ${importId} failed: ${message}`);
      await this.markFailed(importId, [{ row: 0, message }]);
    }
  }

  private async runImport(importId: string): Promise<void> {
    const [job] = await this.db
      .select()
      .from(contactImports)
      .where(eq(contactImports.id, importId));

    if (job?.status !== "processing" || !job.columnMapping) {
      return;
    }

    const [list] = await this.db
      .select()
      .from(contactLists)
      .where(eq(contactLists.id, job.listId));

    const [workspace] = await this.db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, job.workspaceId));

    if (!list || !workspace) {
      await this.markFailed(importId, [{ row: 0, message: "List not found" }]);
      return;
    }

    const optOuts = await this.contactsService.findOptOuts(job.workspaceId);
    const optedOutEmails = new Set(optOuts.map(({ email }) => email));
    const undeliverable = await this.contactsService.findUndeliverableEmails(
      job.workspaceId,
    );
    const optedOutOfList = new Set(
      optOuts
        .filter(({ listId }) => listId === job.listId)
        .flatMap(({ contactId, email }) => [contactId, email]),
    );

    const mapping = job.columnMapping;
    const errors = [...job.errorLog];
    let { processedCount, createdCount, updatedCount } = job;
    // Every finished row is either processed or an error.
    const firstRow = processedCount + errors.length;

    for (let index = firstRow; index < job.parsedRows.length; index += 1) {
      if (index % CHECKPOINT_ROWS === 0) {
        await this.db
          .update(contactImports)
          .set({ processedCount, createdCount, updatedCount, errorLog: errors })
          .where(eq(contactImports.id, importId));
      }

      const rowNumber = index + 1;
      const rawRow = job.parsedRows[index]!;

      try {
        const mapped = this.mapRow(rawRow, mapping);
        if (!mapped.email) {
          errors.push({ row: rowNumber, message: "Missing email" });
          continue;
        }

        await this.planLimitsService.assertCanCreateContact(
          workspace.organizationId,
        );

        const { contact, created } =
          await this.contactsService.upsertContactFromImport(
            job.workspaceId,
            mapped,
            {
              optedOut: optedOutEmails.has(mapped.email),
              suppressed: undeliverable.has(mapped.email),
            },
          );

        if (created) {
          createdCount += 1;
        } else {
          updatedCount += 1;
        }

        await this.listMembersService.ensureListMembership(
          list,
          contact,
          optedOutOfList.has(contact.id) || optedOutOfList.has(contact.email),
        );

        processedCount += 1;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Import row failed";
        errors.push({ row: rowNumber, message });
      }
    }

    await this.db
      .update(contactImports)
      .set({
        status:
          errors.length > 0 && processedCount === 0 ? "failed" : "completed",
        processedCount,
        createdCount,
        updatedCount,
        errorLog: errors,
        parsedRows: [],
      })
      .where(eq(contactImports.id, importId));
  }

  private mapRow(
    row: Record<string, string>,
    mapping: ImportColumnMapping,
  ): {
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    attributes: Record<string, string>;
  } {
    const email = row[mapping.email]?.trim().toLowerCase() ?? "";
    const firstName = mapping.firstName
      ? row[mapping.firstName]?.trim()
      : undefined;
    const lastName = mapping.lastName
      ? row[mapping.lastName]?.trim()
      : undefined;
    const attributes: Record<string, string> = {};

    if (mapping.attributes) {
      for (const [key, column] of Object.entries(mapping.attributes)) {
        if (CONTACT_ATTRIBUTE_KEY_PATTERN.test(key) && row[column]) {
          attributes[key] = row[column].trim();
        }
      }
    }

    for (const [column, value] of Object.entries(row)) {
      if (
        column !== mapping.email &&
        column !== mapping.firstName &&
        column !== mapping.lastName &&
        value.trim() &&
        CONTACT_ATTRIBUTE_KEY_PATTERN.test(this.toAttributeKey(column))
      ) {
        attributes[this.toAttributeKey(column)] = value.trim();
      }
    }

    return { email, firstName, lastName, attributes };
  }

  private toAttributeKey(column: string): string {
    const normalized = column.replace(/[^a-zA-Z0-9_]/g, "_");
    if (/^[0-9]/.test(normalized)) {
      return `field_${normalized}`;
    }
    return normalized;
  }

  private async markFailed(
    importId: string,
    errors: ContactImportErrorData[],
  ): Promise<void> {
    await this.db
      .update(contactImports)
      .set({ status: "failed", errorLog: errors })
      .where(eq(contactImports.id, importId));
  }
}
