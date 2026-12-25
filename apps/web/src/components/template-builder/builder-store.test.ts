import { describe, expect, it } from "vitest";
import { addSection, createEmptyTemplateContent } from "@repo/shared";
import type { TemplateData } from "@repo/shared";
import { createBuilderStore } from "./builder-store";

function createStoreWithTwoSections(canEdit = true) {
  const store = createBuilderStore(canEdit, null, null);
  const { content } = addSection(createEmptyTemplateContent());
  store.getState().init({
    id: "template-1",
    name: "Template",
    content,
    updatedAt: new Date(0),
  } as TemplateData);
  const [first, second] = content.body.map((section) => section.id);
  return { store, content, first: first!, second: second! };
}

const sectionIds = (store: ReturnType<typeof createBuilderStore>) =>
  store.getState().content.body.map((section) => section.id);

describe("builder store", () => {
  it("reports a move and records it as one undo step", () => {
    const { store, first, second } = createStoreWithTwoSections();

    expect(store.getState().moveSection(second, 0)).toBe(true);
    expect(sectionIds(store)).toEqual([second, first]);
    expect(store.getState().saveState).toBe("unsaved");
    expect(store.getState().history.past).toHaveLength(1);

    store.getState().undo();
    expect(sectionIds(store)).toEqual([first, second]);
  });

  it("records nothing for a move that changes nothing", () => {
    const { store, first } = createStoreWithTwoSections();

    expect(store.getState().moveSection(first, 0)).toBe(false);
    expect(store.getState().saveState).toBe("synced");
    expect(store.getState().history.past).toHaveLength(0);
  });

  it("refuses moves in a read-only builder", () => {
    const { store, content, second } = createStoreWithTwoSections(false);

    expect(store.getState().moveSection(second, 0)).toBe(false);
    expect(store.getState().content).toEqual(content);
  });

  it("groups quick edits of one block, but not explicit records or skips", () => {
    const { store, first } = createStoreWithTwoSections();
    const { updateBlockProps, updateBlock } = store.getState();
    const undoSteps = () => store.getState().history.past.length;

    updateBlockProps(first, { a: 1 });
    updateBlockProps(first, { a: 2 });
    expect(undoSteps()).toBe(1);

    updateBlockProps(first, { a: 3 }, { history: "skip" });
    expect(undoSteps()).toBe(1);

    updateBlock(first, { props: { a: 4 } });
    updateBlock(first, { props: { a: 5 } });
    expect(undoSteps()).toBe(3);
  });
});
