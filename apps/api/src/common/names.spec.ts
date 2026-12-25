import { copyName } from "./names";

describe("copyName", () => {
  it("appends a copy suffix", () => {
    expect(copyName("Welcome")).toBe("Welcome (copy)");
  });

  it("keeps the result within the name length limit", () => {
    const name = "a".repeat(255);
    const duplicated = copyName(name);

    expect(duplicated).toHaveLength(255);
    expect(duplicated.endsWith(" (copy)")).toBe(true);
  });
});
