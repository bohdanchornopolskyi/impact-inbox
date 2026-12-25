import { NotFoundException } from "@nestjs/common";
import { drizzle } from "drizzle-orm/pg-proxy";
import { UnsubscribeService } from "./unsubscribe.service";

const send = {
  id: "send-1",
  email: "ada@example.com",
  unsubscribedAt: null as string | null,
  workspaceName: "Acme",
  listId: "list-1" as string | null,
  listName: "News" as string | null,
  contactId: "contact-1" as string | null,
  globalUnsubscribedAt: null as string | null,
  membershipStatus: "subscribed" as string | null,
};
const optedOutAt = "2026-01-01 00:00:00";

function setup(...results: (typeof send)[]) {
  const writes: { sql: string; params: unknown[] }[] = [];
  let read = 0;
  const db = drizzle((sql, params) => {
    if (!sql.startsWith("select")) {
      writes.push({ sql, params });
      return Promise.resolve({ rows: [] });
    }
    const row = results[Math.min(read++, results.length - 1)];
    return Promise.resolve({ rows: row ? [Object.values(row)] : [] });
  });
  const transaction = jest.fn((run: (tx: typeof db) => unknown) => run(db));
  Object.assign(db, { transaction });

  return { service: new UnsubscribeService(db as never), writes, transaction };
}

const tables = (writes: { sql: string }[]) =>
  writes.map(({ sql }) => /"(\w+)"/.exec(sql)?.[1]);

describe("UnsubscribeService", () => {
  it("previews with a masked email and writes nothing", async () => {
    const { service, writes } = setup(send);

    await expect(service.preview("token")).resolves.toEqual({
      emailMasked: "ad***@example.com",
      listName: "News",
      workspaceName: "Acme",
      listUnsubscribed: false,
      globalUnsubscribed: false,
    });
    expect(writes).toEqual([]);
  });

  it.each(["unknown", "", "nul\0byte"])("rejects token %j", async (token) => {
    const { service, writes } = setup();

    await expect(service.preview(token)).rejects.toThrow(NotFoundException);
    await expect(service.unsubscribe({ token, list: true })).rejects.toThrow(
      NotFoundException,
    );
    expect(writes).toEqual([]);
  });

  it("leaves the list once, in a transaction", async () => {
    const { service, writes, transaction } = setup(send, {
      ...send,
      membershipStatus: "unsubscribed",
      unsubscribedAt: optedOutAt,
    });

    await expect(
      service.unsubscribe({ token: "token", list: true }),
    ).resolves.toMatchObject({
      listUnsubscribed: true,
      globalUnsubscribed: false,
    });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tables(writes)).toEqual(["list_members", "recipient_sends"]);
    expect(writes[0]!.sql).toMatch(
      /on conflict .* do update set .* where "list_members"."status" <> /,
    );
    expect(writes[1]!.sql).toContain(
      '"recipient_sends"."unsubscribed_at" is null',
    );
  });

  it("opts out of all email without touching the first opt-out date", async () => {
    const { service, writes } = setup(send, {
      ...send,
      globalUnsubscribedAt: optedOutAt,
    });

    await expect(
      service.unsubscribe({ token: "token", global: true }),
    ).resolves.toMatchObject({ globalUnsubscribed: true });
    expect(tables(writes)).toEqual(["contacts", "recipient_sends"]);
    expect(writes[0]!.sql).toContain(
      '"contacts"."global_unsubscribed_at" is null',
    );
  });

  it("records the opt-out on the send when the contact was deleted", async () => {
    const deleted = { ...send, contactId: null, membershipStatus: null };
    const { service, writes } = setup(deleted, {
      ...deleted,
      unsubscribedAt: optedOutAt,
    });

    await expect(
      service.unsubscribe({ token: "token", list: true, global: true }),
    ).resolves.toMatchObject({ globalUnsubscribed: true });
    expect(tables(writes)).toEqual(["recipient_sends"]);
  });

  it("records the opt-out on the send when the list was deleted", async () => {
    const { service, writes } = setup({
      ...send,
      listId: null,
      listName: null,
      membershipStatus: null,
    });

    await expect(
      service.unsubscribe({ token: "token", list: true }),
    ).resolves.toMatchObject({ listName: null, globalUnsubscribed: false });
    expect(tables(writes)).toEqual(["recipient_sends"]);
  });

  it("answers the test token without using the database", async () => {
    const service = new UnsubscribeService(null as never);

    await expect(service.preview("test")).resolves.toMatchObject({
      listUnsubscribed: false,
    });
    await expect(
      service.unsubscribe({ token: "test", list: true }),
    ).resolves.toMatchObject({ listUnsubscribed: true });
  });
});
