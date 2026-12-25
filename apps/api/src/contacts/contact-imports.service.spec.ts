import { drizzle } from "drizzle-orm/pg-proxy";
import { ContactImportsService } from "./contact-imports.service";
import { ContactsService } from "./contacts.service";
import { ListMembersService } from "./list-members.service";

describe("ContactImportsService with people who opted out", () => {
  const email = "ada@example.com";

  async function importRow(options: {
    optOut?: { contactId: string | null; email: string; listId: string | null };
    contactExists?: boolean;
  }) {
    const job = {
      id: "import-1",
      workspaceId: "ws-1",
      listId: "list-1",
      status: "pending_confirmation",
      columnMapping: { email: "Email" },
      parsedRows: [{ Email: "Ada@Example.com" }],
      rowCount: 1,
      errorLog: [],
      processedCount: 0,
      createdCount: 0,
      updatedCount: 0,
    };
    const list = { id: "list-1", name: "News", doubleOptInEnabled: true };
    const contact = {
      id: "contact-1",
      email,
      globalUnsubscribedAt: null as Date | null,
      suppressedAt: null,
    };
    const results = [
      [job],
      [{ ...job, status: "processing" }],
      [list],
      [{ organizationId: "org-1" }],
      [job],
    ];
    const importsDb = {
      select: () => ({
        from: () => ({ where: () => Promise.resolve(results.shift()) }),
      }),
      update: () => ({
        set: () => ({
          where: () => ({ returning: () => Promise.resolve([job]) }),
        }),
      }),
    };
    const inserted: Record<string, unknown>[] = [];
    const db = {
      select: () => ({
        from: () => ({ where: () => Promise.resolve([]) }),
      }),
      insert: () => ({
        values: (values: Record<string, unknown>) => {
          inserted.push(values);
          return {
            returning: () =>
              Promise.resolve([
                "email" in values ? { ...contact, ...values } : values,
              ]),
          };
        },
      }),
      update: () => ({
        set: () => ({
          where: () => ({ returning: () => Promise.resolve([contact]) }),
        }),
      }),
      delete: () => ({ where: () => Promise.resolve() }),
    };
    const sendDoubleOptInEmail = jest.fn();
    const contactsService = new ContactsService(db as never, {} as never);
    jest
      .spyOn(contactsService, "findOptOuts")
      .mockResolvedValue(options.optOut ? [options.optOut] : []);
    jest
      .spyOn(contactsService, "findUndeliverableEmails")
      .mockResolvedValue(new Set());
    if (options.contactExists) {
      jest
        .spyOn(contactsService, "findContactByEmail")
        .mockResolvedValue(contact as never);
    }

    await new ContactImportsService(
      importsDb as never,
      {
        assertCanImport: jest.fn(),
        assertCanCreateContact: jest.fn(),
      } as never,
      {} as never,
      contactsService,
      new ListMembersService(
        db as never,
        contactsService,
        {} as never,
        { sendDoubleOptInEmail } as never,
      ),
      {} as never,
    ).executeImport("ws-1", "org-1", "import-1", {
      columnMapping: { email: "Email" },
    });

    return {
      contact: inserted.find((values) => "email" in values),
      membership: inserted.find((values) => "status" in values),
      sendDoubleOptInEmail,
    };
  }

  it("keeps a deleted contact unsubscribed when imported again", async () => {
    const result = await importRow({
      optOut: { contactId: null, email, listId: null },
    });

    expect(result.contact?.globalUnsubscribedAt).toBeInstanceOf(Date);
    expect(result.membership?.status).toBe("unsubscribed");
    expect(result.sendDoubleOptInEmail).not.toHaveBeenCalled();
  });

  it("keeps a removed member unsubscribed when imported again", async () => {
    const result = await importRow({
      contactExists: true,
      optOut: {
        contactId: "contact-1",
        email: "old@example.com",
        listId: "list-1",
      },
    });

    expect(result.membership?.status).toBe("unsubscribed");
    expect(result.sendDoubleOptInEmail).not.toHaveBeenCalled();
  });

  it("still adds people who left a different list or never opted out", async () => {
    const otherList = await importRow({
      contactExists: true,
      optOut: { contactId: "contact-1", email, listId: "list-2" },
    });
    expect(otherList.membership?.status).toBe("pending");

    const fresh = await importRow({});
    expect(fresh.contact?.globalUnsubscribedAt).toBeNull();
    expect(fresh.membership?.status).toBe("pending");
  });

  it("looks up opt-outs only in the workspace", async () => {
    const queries: { sql: string; params: unknown[] }[] = [];
    const db = drizzle((sql, params) => {
      queries.push({ sql, params });
      return Promise.resolve({ rows: [] });
    });
    await new ContactsService(db as never, {} as never).findOptOuts("ws-1", {
      email,
    });

    expect(queries[0]!.sql).toContain('"campaigns"."workspace_id" = $1');
    expect(queries[0]!.sql).toContain(
      '"recipient_sends"."unsubscribed_at" is not null',
    );
    expect(queries[0]!.params).toEqual(["ws-1", email]);
  });
});
