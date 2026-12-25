import { BadRequestException, NotFoundException } from "@nestjs/common";
import { encryptCredentials } from "./credentials";
import { SendProvidersService } from "./send-providers.service";

const originalSecret = process.env.APP_SECRET;
const workspaceId = "workspace-1";

/** Records writes in order and answers each select from a queue. */
function fakeDatabase(...selects: unknown[][]) {
  const writes: [string, Record<string, unknown>?][] = [];
  const chain = (result: () => unknown[]) => {
    const query: Record<string, unknown> = {};
    for (const step of ["from", "where", "orderBy", "limit", "for"]) {
      query[step] = () => query;
    }
    query.then = (resolve: (rows: unknown[]) => void) => resolve(result());
    return query;
  };
  const write = (kind: string) => (values: Record<string, unknown>) => {
    writes.push([kind, values]);
    const row = { ...provider("p1"), ...values };
    const query = chain(() => [row]);
    query.returning = () => Promise.resolve([row]);
    return query;
  };
  const db = {
    select: () => chain(() => selects.shift() ?? []),
    insert: () => ({ values: write("insert") }),
    update: () => ({ set: write("update") }),
    delete: () => {
      writes.push(["delete"]);
      return chain(() => []);
    },
    transaction: (run: (tx: unknown) => unknown) => run(db),
  };
  return { writes, service: new SendProvidersService(db as never) };
}

function provider(id: string, isDefault = false) {
  return {
    id,
    workspaceId,
    type: "resend",
    isDefault,
    encryptedCredentials: encryptCredentials(id, { apiKey: "key" }),
  };
}

const input = {
  type: "resend" as const,
  name: "Main",
  fromName: "Acme",
  fromEmail: "news@acme.test",
  credentials: { apiKey: "key" },
};
const lock = [{ id: workspaceId }];

describe("SendProvidersService defaults", () => {
  beforeAll(() => {
    process.env.APP_SECRET = "unit-test-secret-unit-test-secret";
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.APP_SECRET;
    } else {
      process.env.APP_SECRET = originalSecret;
    }
  });

  it("makes the first provider the default even when asked not to", async () => {
    const { service, writes } = fakeDatabase(lock, []);
    await service.create(workspaceId, { ...input, isDefault: false });
    expect(writes).toEqual([
      ["insert", expect.objectContaining({ isDefault: true })],
    ]);
  });

  it("clears the old default before setting a new one", async () => {
    const created = fakeDatabase(lock, [{ id: "p0" }]);
    await created.service.create(workspaceId, { ...input, isDefault: true });
    expect(created.writes).toEqual([
      ["update", { isDefault: false }],
      ["insert", expect.objectContaining({ isDefault: true })],
    ]);

    const updated = fakeDatabase(lock, [provider("p1")]);
    await updated.service.update(workspaceId, "p1", {
      type: "resend",
      isDefault: true,
    });
    expect(updated.writes).toEqual([
      ["update", { isDefault: false }],
      ["update", expect.objectContaining({ isDefault: true })],
    ]);
  });

  it("moves scheduled campaigns before the delete and keeps one default", async () => {
    const usual = fakeDatabase(lock, [provider("p1")], [{ id: "p2" }]);
    await usual.service.delete(workspaceId, "p1");
    expect(usual.writes).toEqual([
      ["update", { sendProviderId: "p2" }],
      ["delete"],
    ]);

    const byDefault = fakeDatabase(
      lock,
      [provider("p1", true)],
      [{ id: "p2" }],
    );
    await byDefault.service.delete(workspaceId, "p1");
    expect(byDefault.writes).toEqual([
      ["update", { sendProviderId: "p2" }],
      ["delete"],
      ["update", { isDefault: true }],
    ]);

    const only = fakeDatabase(lock, [provider("p1", true)], []);
    await only.service.delete(workspaceId, "p1");
    expect(only.writes).toEqual([["delete"]]);
  });

  it("refuses a type change, an unknown provider and a missing default", async () => {
    await expect(
      fakeDatabase(lock, [provider("p1")]).service.update(workspaceId, "p1", {
        type: "smtp",
        name: "Other",
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      fakeDatabase([]).service.getForSending(workspaceId, "p9"),
    ).rejects.toThrow(NotFoundException);
    await expect(
      fakeDatabase([]).service.getForSending(workspaceId, null),
    ).rejects.toThrow(BadRequestException);
  });
});
