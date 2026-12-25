import type { SendProviderData } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { sendProviderOptions, withSelected } from "./select-options";

describe("withSelected", () => {
  const options = [{ value: "a", label: "A" }];

  it("keeps the options when the value is empty or already listed", () => {
    expect(withSelected(options, "", "Gone")).toBe(options);
    expect(withSelected(options, "a", "Gone")).toBe(options);
  });

  it("adds a selected value that is missing from the options", () => {
    expect(withSelected(options, "b", "Gone")).toEqual([
      { value: "b", label: "Gone" },
      ...options,
    ]);
  });
});

describe("sendProviderOptions", () => {
  it("names the default provider in the empty option", () => {
    const providers = [
      { id: "a", name: "Main", isDefault: true },
      { id: "b", name: "Backup", isDefault: false },
    ] as SendProviderData[];

    expect(sendProviderOptions(providers)).toEqual([
      { value: "", label: "Workspace default (Main)" },
      { value: "a", label: "Main" },
      { value: "b", label: "Backup" },
    ]);
  });

  it("offers only the workspace default before providers load", () => {
    expect(sendProviderOptions(undefined)).toEqual([
      { value: "", label: "Workspace default" },
    ]);
  });
});
