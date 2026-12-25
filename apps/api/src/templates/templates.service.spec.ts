import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import type { TemplatesSelect } from "@repo/db";
import { renderTemplate } from "@repo/email-renderer";
import { DEFAULT_TEMPLATE_CONTENT } from "@repo/shared";
import { PlanLimitsService } from "src/billing/plan-limits.service";
import { DATABASE_TOKEN } from "src/database/database.constants";
import { duplicateTemplateName, TemplatesService } from "./templates.service";

jest.mock("@repo/email-renderer", () => ({
  renderTemplate: jest.fn(),
}));

describe("TemplatesService", () => {
  let service: TemplatesService;

  const mockSelect = jest.fn();
  const mockFrom = jest.fn();
  const mockWhere = jest.fn();
  const mockInsert = jest.fn();
  const mockUpdate = jest.fn();

  const mockPlanLimitsService = {
    canExport: jest.fn(),
  };

  const mockDb = {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
  };

  const templateRow = {
    id: "tpl-1",
    workspaceId: "ws-1",
    name: "Welcome",
    content: DEFAULT_TEMPLATE_CONTENT,
    archivedAt: null,
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
  };

  beforeEach(async () => {
    jest.mocked(renderTemplate).mockResolvedValue({
      html: "<html></html>",
      text: "",
    });
    mockSelect.mockReturnValue({ from: mockFrom });
    mockFrom.mockReturnValue({ where: mockWhere });
    mockWhere.mockResolvedValue([]);
    mockInsert.mockReturnValue({
      values: jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([templateRow]),
      }),
    });
    mockUpdate.mockReturnValue({
      set: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([templateRow]),
        }),
      }),
    });
    mockPlanLimitsService.canExport.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TemplatesService,
        { provide: DATABASE_TOKEN, useValue: mockDb },
        { provide: PlanLimitsService, useValue: mockPlanLimitsService },
      ],
    }).compile();

    service = module.get<TemplatesService>(TemplatesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("previewContent", () => {
    it("renders valid content", async () => {
      const rendered = { html: "<html></html>", text: "Hello" };
      (renderTemplate as jest.Mock).mockResolvedValue(rendered);

      await expect(
        service.previewContent(DEFAULT_TEMPLATE_CONTENT),
      ).resolves.toEqual(rendered);

      expect(renderTemplate).toHaveBeenCalledWith(DEFAULT_TEMPLATE_CONTENT);
    });

    it("rejects invalid content", async () => {
      await expect(
        service.previewContent({ version: 2, settings: {}, body: [] } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("maps render failures to bad request", async () => {
      (renderTemplate as jest.Mock).mockRejectedValue(
        new Error("render failed"),
      );

      await expect(
        service.previewContent(DEFAULT_TEMPLATE_CONTENT),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("previewTemplate", () => {
    it("loads template and renders validated content", async () => {
      mockWhere.mockResolvedValueOnce([templateRow]);
      const rendered = { html: "<html></html>", text: "" };
      (renderTemplate as jest.Mock).mockResolvedValue(rendered);

      await expect(service.previewTemplate("ws-1", "tpl-1")).resolves.toEqual(
        rendered,
      );
    });

    it("throws when template is missing", async () => {
      mockWhere.mockResolvedValueOnce([]);

      await expect(
        service.previewTemplate("ws-1", "missing"),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("rejects invalid stored content", async () => {
      mockWhere.mockResolvedValueOnce([
        { ...templateRow, content: { version: 2, body: [] } },
      ]);

      await expect(
        service.previewTemplate("ws-1", "tpl-1"),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe("exportTemplate", () => {
    it("checks plan limits and returns export bundle", async () => {
      mockWhere.mockResolvedValueOnce([templateRow]);
      const rendered = { html: "<html></html>", text: "Hello" };
      (renderTemplate as jest.Mock).mockResolvedValue(rendered);

      await expect(
        service.exportTemplate("ws-1", "tpl-1", "org-1"),
      ).resolves.toEqual({
        html: rendered.html,
        text: rendered.text,
        fileName: "welcome.html",
      });

      expect(mockPlanLimitsService.canExport).toHaveBeenCalledWith("org-1");
    });
  });

  describe("createTemplate", () => {
    it("creates with default content", async () => {
      const result = await service.createTemplate("ws-1", { name: "Welcome" });

      expect(result.name).toBe("Welcome");
      expect(result.content).toEqual(DEFAULT_TEMPLATE_CONTENT);
      expect(result.archivedAt).toBeNull();
    });
  });

  describe("duplicateTemplate", () => {
    it("copies name, content, and list preview into a new template", async () => {
      const source = {
        ...templateRow,
        listPreviewHtml: "<html>preview</html>",
      };
      mockWhere.mockResolvedValueOnce([source]);

      const values = jest.fn().mockReturnValue({
        returning: jest
          .fn()
          .mockResolvedValue([
            { ...source, id: "tpl-2", name: "Welcome (copy)" },
          ]),
      });
      mockInsert.mockReturnValueOnce({ values });

      const result = await service.duplicateTemplate("ws-1", "tpl-1");

      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceId: "ws-1",
          name: "Welcome (copy)",
          content: source.content,
          listPreviewHtml: source.listPreviewHtml,
        }),
      );
      expect(result.id).toBe("tpl-2");
      expect(result.name).toBe("Welcome (copy)");
    });

    it("throws when the source template is missing", async () => {
      mockWhere.mockResolvedValueOnce([]);

      await expect(
        service.duplicateTemplate("ws-1", "missing"),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("duplicateTemplateName", () => {
    it("appends a copy suffix", () => {
      expect(duplicateTemplateName("Welcome")).toBe("Welcome (copy)");
    });

    it("keeps the result within the name length limit", () => {
      const name = "a".repeat(255);
      const duplicated = duplicateTemplateName(name);

      expect(duplicated).toHaveLength(255);
      expect(duplicated.endsWith(" (copy)")).toBe(true);
    });
  });

  describe("listTemplates", () => {
    it("returns active templates by default", async () => {
      mockWhere.mockResolvedValueOnce([templateRow]);

      await service.listTemplates("ws-1", {});

      expect(mockSelect).toHaveBeenCalled();
    });
  });

  describe("updateTemplate", () => {
    it("archives a template", async () => {
      mockWhere.mockResolvedValueOnce([templateRow]);
      const archivedRow = {
        ...templateRow,
        archivedAt: new Date("2024-06-01"),
      };
      mockUpdate.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([archivedRow]),
          }),
        }),
      });

      const result = await service.updateTemplate("ws-1", "tpl-1", {
        archived: true,
        expectedUpdatedAt: templateRow.updatedAt.toISOString(),
      });

      expect(result.archivedAt).toEqual(archivedRow.archivedAt);
    });

    it("guards the UPDATE on the updatedAt token when supplied", async () => {
      mockWhere.mockResolvedValueOnce([templateRow]);
      const set = jest
        .fn<unknown, [Partial<TemplatesSelect>]>()
        .mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([templateRow]),
          }),
        });
      mockUpdate.mockReturnValue({ set });

      jest.mocked(renderTemplate).mockResolvedValue({
        html: "<html>headline</html>",
        text: "headline",
      });

      await service.updateTemplate("ws-1", "tpl-1", {
        content: DEFAULT_TEMPLATE_CONTENT,
        expectedUpdatedAt: templateRow.updatedAt.toISOString(),
      });

      const setArg = set.mock.calls[0]![0];
      expect(setArg.updatedAt).toBeInstanceOf(Date);
      expect(setArg.content).toEqual(DEFAULT_TEMPLATE_CONTENT);
      expect(setArg.listPreviewHtml).toBeUndefined();
      expect(set.mock.calls[1]![0]).toEqual({
        listPreviewHtml: "<html>headline</html>",
        updatedAt: templateRow.updatedAt,
      });
    });

    it("keeps the saved content when list preview rendering fails", async () => {
      mockWhere.mockResolvedValueOnce([templateRow]);
      const savedRow = {
        ...templateRow,
        listPreviewHtml: "<html>previous</html>",
      };
      const set = jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([savedRow]),
        }),
      });
      mockUpdate.mockReturnValue({ set });
      jest.mocked(renderTemplate).mockRejectedValue(new Error("qr failed"));

      const result = await service.updateTemplate("ws-1", "tpl-1", {
        content: DEFAULT_TEMPLATE_CONTENT,
        expectedUpdatedAt: templateRow.updatedAt.toISOString(),
      });

      expect(result.content).toEqual(DEFAULT_TEMPLATE_CONTENT);
      expect(result.listPreviewHtml).toBe("<html>previous</html>");
      expect(set).toHaveBeenCalledTimes(1);
    });

    it("throws 409 when the updatedAt token is stale", async () => {
      mockWhere.mockResolvedValueOnce([templateRow]);
      mockUpdate.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            // Guarded UPDATE matched zero rows → conflict.
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(
        service.updateTemplate("ws-1", "tpl-1", {
          content: DEFAULT_TEMPLATE_CONTENT,
          expectedUpdatedAt: new Date("2020-01-01").toISOString(),
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });
});
