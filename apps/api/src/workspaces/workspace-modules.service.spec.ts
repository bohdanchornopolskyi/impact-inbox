import { NotFoundException } from "@nestjs/common";
import { WorkspaceAccessService } from "./workspace-access.service";
import { WorkspaceModulesService } from "./workspace-modules.service";

describe("WorkspaceModulesService", () => {
  const mockWhere = jest.fn();
  const mockInsert = jest.fn();
  const db = {
    select: () => ({ from: () => ({ where: mockWhere }) }),
    insert: mockInsert,
  } as never;
  const service = new WorkspaceModulesService(
    db,
    new WorkspaceAccessService(db),
  );

  afterEach(() => {
    jest.resetAllMocks();
  });

  it("returns the saved library without inserting starters", async () => {
    const rows = [
      {
        id: "mod-1",
        workspaceId: "ws-1",
        name: "Renamed header",
        content: { id: "section-1", type: "section", children: [] },
      },
    ];
    mockWhere
      .mockResolvedValueOnce([
        {
          id: "ws-1",
          name: "Acme",
          physicalAddress: null,
          brandKit: null,
        },
      ])
      .mockResolvedValueOnce(rows);

    await expect(service.listModules("ws-1")).resolves.toEqual(rows);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("does not recreate a library the user emptied", async () => {
    mockWhere.mockResolvedValueOnce([
      {
        id: "ws-1",
        name: "Acme",
        physicalAddress: null,
        brandKit: null,
      },
    ]);
    mockWhere.mockResolvedValueOnce([]);

    await expect(service.listModules("ws-1")).resolves.toEqual([]);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("fails when the workspace does not exist", async () => {
    mockWhere.mockResolvedValueOnce([]);

    await expect(service.listModules("missing")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(mockInsert).not.toHaveBeenCalled();
  });
});
