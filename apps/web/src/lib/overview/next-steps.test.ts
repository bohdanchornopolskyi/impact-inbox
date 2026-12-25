import { describe, expect, it } from "vitest";
import { nextSteps } from "./next-steps";

const empty = {
  contacts: { total: 0, active: 0, unsubscribed: 0, suppressed: 0 },
  templates: 0,
  campaigns: 0,
  lists: { total: 0, largest: [] },
};
const ready = {
  contacts: { total: 1, active: 1, unsubscribed: 0, suppressed: 0 },
  templates: 1,
  campaigns: 1,
  lists: { total: 1, largest: [] },
};
const address = {
  streetLine1: "1 Main St",
  streetLine2: "",
  city: "Springfield",
  state: "",
  postalCode: "12345",
  country: "US",
};
const labels = (input: Parameters<typeof nextSteps>[0]) =>
  nextSteps(input).map((step) => step.label);

describe("nextSteps", () => {
  it("lists everything for a new workspace", () => {
    expect(labels({ overview: empty, providers: [], address: null })).toEqual([
      "Add contacts",
      "Create a list",
      "Create a template",
      "Set up a send provider",
      "Add your postal address",
      "Create a campaign",
    ]);
  });

  it("is empty once the workspace is set up", () => {
    expect(
      labels({ overview: ready, providers: [{ isDefault: true }], address }),
    ).toEqual([]);
  });

  it("asks for a provider only when it knows there is no default", () => {
    expect(
      labels({ overview: ready, providers: undefined, address }),
    ).toEqual([]);
    expect(
      labels({ overview: ready, providers: [{ isDefault: false }], address }),
    ).toEqual(["Set up a send provider"]);
  });
});
