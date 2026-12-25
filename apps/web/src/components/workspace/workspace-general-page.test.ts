// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const workspace = {
  id: "workspace",
  slug: "acme",
  name: "Acme",
  role: "owner",
  physicalAddress: null,
};
const save = vi.fn(async () => workspace);

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/contexts/workspace-context", () => ({
  useWorkspace: () => ({ workspace }),
}));
vi.mock("@/lib/workspaces/workspace-hooks", () => ({
  useUpdateWorkspaceSettings: () => ({ mutateAsync: save }),
}));
vi.mock("@/components/workspace/workspace-danger-section", () => ({
  WorkspaceDangerSection: () => null,
}));

import { WorkspaceGeneralPage } from "./workspace-general-page";

let root: Root;

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  save.mockClear();
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(WorkspaceGeneralPage),
      ),
    );
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function field(name: string) {
  return document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
}

async function edit(name: string, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(field(name), value);
    field(name).dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function click(label: string) {
  await act(async () => {
    [...document.querySelectorAll("button")]
      .find((item) => item.textContent === label)!
      .click();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

it("saves an edit, then notices the next one", async () => {
  await edit("name", "Acme Mail");
  expect(document.body.textContent).toContain("1 unsaved change");
  await click("Save changes");
  expect(save).toHaveBeenLastCalledWith({
    workspaceId: "workspace",
    input: { name: "Acme Mail" },
  });
  expect(document.body.textContent).toContain("No unsaved changes");

  await edit("city", "Leeds");
  expect(document.body.textContent).toContain("1 unsaved change");
});

it("discards edits, then notices the next one", async () => {
  await edit("name", "Acme Mail");
  await click("Discard");
  expect(field("name").value).toBe("Acme");
  expect(document.body.textContent).toContain("No unsaved changes");

  await edit("name", "Acme News");
  expect(document.body.textContent).toContain("1 unsaved change");
});

it("clears an error once the field is fixed", async () => {
  await edit("name", "");
  await click("Save changes");
  expect(document.body.textContent).toContain("Enter a workspace name");

  await edit("name", "Acme News");
  expect(document.body.textContent).not.toContain("Enter a workspace name");
});
