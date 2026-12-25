import { Logger } from "@nestjs/common";
import { ListMembersService } from "./list-members.service";

describe("ListMembersService when the double opt-in email fails", () => {
  const membership = { id: "member-1", status: "pending" };
  const contact = { id: "contact-1", email: "ada@example.com" };

  function createService(existing: object[]) {
    const where = jest
      .fn()
      .mockResolvedValueOnce(existing)
      .mockResolvedValue([membership]);
    const from = { where, innerJoin: () => ({ where }) };
    const db = {
      select: () => ({ from: () => from }),
      insert: () => ({
        values: () => ({ returning: () => Promise.resolve([membership]) }),
      }),
      delete: () => ({ where: () => Promise.resolve() }),
    };
    const list = { name: "News", doubleOptInEnabled: true };

    return new ListMembersService(
      db as never,
      {
        findContact: () => Promise.resolve(contact),
        findOptOuts: () => Promise.resolve([]),
      } as never,
      { findList: () => Promise.resolve(list) } as never,
      {
        sendDoubleOptInEmail: jest.fn().mockRejectedValue(new Error("down")),
      } as never,
    );
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps the added member as pending and logs", async () => {
    const error = jest.spyOn(Logger.prototype, "error").mockImplementation();

    await expect(
      createService([]).addMember("ws-1", "org-1", "list-1", {
        contactId: contact.id,
      }),
    ).resolves.toMatchObject({ status: "pending" });
    expect(error).toHaveBeenCalled();
  });

  it("keeps an imported member as pending and logs", async () => {
    const error = jest.spyOn(Logger.prototype, "error").mockImplementation();

    await expect(
      createService([]).ensureListMembership(
        { id: "list-1", name: "News", doubleOptInEnabled: true } as never,
        contact as never,
        false,
      ),
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });

  it("reports the failure on an explicit resend", async () => {
    await expect(
      createService([membership]).resendConfirm("ws-1", "list-1", contact.id),
    ).rejects.toThrow("down");
  });
});
