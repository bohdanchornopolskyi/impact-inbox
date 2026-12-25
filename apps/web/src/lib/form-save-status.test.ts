import { describe, expect, it } from "vitest";
import { formSaveStatus } from "./form-save-status";

describe("formSaveStatus", () => {
  it("reports saving first", () => {
    expect(
      formSaveStatus({ isSaving: true, hasErrors: true, dirtyCount: 2 }),
    ).toEqual({ tone: "saving", label: "Saving" });
  });

  it("reports errors over unsaved changes", () => {
    expect(
      formSaveStatus({ isSaving: false, hasErrors: true, dirtyCount: 1 }).tone,
    ).toBe("error");
  });

  it("reports the unsaved count", () => {
    expect(
      formSaveStatus({ isSaving: false, hasErrors: false, dirtyCount: 1 }),
    ).toEqual({ tone: "unsaved", label: "1 unsaved change" });
    expect(
      formSaveStatus({ isSaving: false, hasErrors: false, dirtyCount: 3 }),
    ).toEqual({ tone: "unsaved", label: "3 unsaved changes" });
    expect(
      formSaveStatus({ isSaving: false, hasErrors: false, dirtyCount: 0 }),
    ).toEqual({ tone: "saved", label: "No unsaved changes" });
  });
});
