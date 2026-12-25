/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from "vitest";
import { buildCanvasBridgeDocument } from "./canvas-bridge";

type ParentMessage = {
  type: string;
  [key: string]: unknown;
};

function extractBridgeScript(documentHtml: string): string {
  const match = documentHtml.match(
    /<script id="canvas-bridge-script">([\s\S]*?)<\/script>/,
  );
  if (!match?.[1]) {
    throw new Error("bridge script missing from document");
  }
  return match[1];
}

function installDocumentCommandStubs(doc: Document) {
  const documentWithCommands = doc as Document & {
    queryCommandState?: (command: string) => boolean;
    execCommand?: (command: string, showUI?: boolean, value?: string) => boolean;
  };
  documentWithCommands.queryCommandState = () => false;
  documentWithCommands.execCommand = () => true;
}

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function createEditHarness(bodyHtml: string) {
  const messages: ParentMessage[] = [];
  const iframe = document.createElement("iframe");
  document.body.appendChild(iframe);

  const contentWindow = iframe.contentWindow;
  const contentDocument = iframe.contentDocument;
  if (!contentWindow || !contentDocument) {
    throw new Error("iframe document unavailable");
  }
  const iframeWindow = contentWindow;
  const iframeDocument = contentDocument;

  const parentProxy = {
    postMessage(data: unknown) {
      messages.push(data as ParentMessage);
    },
  };

  Object.defineProperty(iframeWindow, "parent", {
    configurable: true,
    writable: true,
    value: parentProxy,
  });

  iframeDocument.open();
  iframeDocument.write(`<!doctype html><html><body>${bodyHtml}</body></html>`);
  iframeDocument.close();
  installDocumentCommandStubs(iframeDocument);

  const bridged = buildCanvasBridgeDocument(
    `<html><body>${bodyHtml}</body></html>`,
    { canEdit: true },
  );
  (iframeWindow as Window & { eval(code: string): unknown }).eval(
    extractBridgeScript(bridged),
  );

  function postFromParent(data: object) {
    iframeWindow.dispatchEvent(
      new MessageEvent("message", {
        data,
        source: parentProxy as MessageEventSource,
      }),
    );
  }

  function messagesOfType(type: string) {
    return messages.filter((message) => message.type === type);
  }

  function requireBlock(blockId: string) {
    const block = iframeDocument.querySelector(`[data-block-id="${blockId}"]`);
    if (!block) {
      throw new Error(`block ${blockId} not found`);
    }
    return block;
  }

  return {
    iframe,
    iframeWindow,
    iframeDocument,
    messages,
    messagesOfType,
    postFromParent,
    clickBlock(blockId: string) {
      requireBlock(blockId).dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    dblclickEditable(blockId: string) {
      const block = requireBlock(blockId);
      const editable =
        (block.querySelector("[data-editable]") as HTMLElement | null) ??
        (block.querySelector("h1,h2,h3,h4,h5,h6,p,span") as HTMLElement | null) ??
        (block as HTMLElement);
      editable.dispatchEvent(
        new MouseEvent("dblclick", {
          bubbles: true,
          cancelable: true,
        }),
      );
    },
  };
}

const openHarnesses: Array<{ iframe: HTMLIFrameElement }> = [];

afterEach(() => {
  for (const harness of openHarnesses.splice(0)) {
    harness.iframe.remove();
  }
  document.body.innerHTML = "";
});

describe("canvas bridge edit lifecycle", () => {
  it("posts block-select on click", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="heading-1" data-block-type="heading"><h1 data-editable data-editable-prop="text">Hello</h1></div>`,
    );
    openHarnesses.push(harness);

    harness.clickBlock("heading-1");

    expect(harness.messagesOfType("block-select")).toEqual([
      { type: "block-select", blockId: "heading-1" },
    ]);
  });

  it("posts plain edit-start then commit on blur", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="heading-1" data-block-type="heading"><h1 data-editable data-editable-prop="text">Hello</h1></div>`,
    );
    openHarnesses.push(harness);

    harness.postFromParent({
      type: "select-block",
      blockId: "heading-1",
      label: "Heading",
    });
    harness.dblclickEditable("heading-1");
    await wait(0);

    expect(harness.messagesOfType("block-edit-start")).toEqual([
      { type: "block-edit-start", blockId: "heading-1", editKind: "plain" },
    ]);

    const editable = harness.iframeDocument.querySelector(
      "[data-block-id='heading-1'] [data-editable]",
    ) as HTMLElement;
    expect(editable.isContentEditable).toBe(true);
    editable.replaceChildren(harness.iframeDocument.createTextNode("Updated"));
    editable.dispatchEvent(
      new FocusEvent("blur", { bubbles: true }),
    );

    expect(harness.messagesOfType("block-edit-commit")).toEqual([
      {
        type: "block-edit-commit",
        blockId: "heading-1",
        prop: "text",
        value: "Updated",
      },
    ]);
  });

  it("cancels plain edit via Escape without commit", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="text-1" data-block-type="text"><p data-editable data-editable-prop="text">Body</p></div>`,
    );
    openHarnesses.push(harness);

    harness.postFromParent({ type: "select-block", blockId: "text-1" });
    harness.dblclickEditable("text-1");
    await wait(0);

    const editable = harness.iframeDocument.querySelector(
      "[data-block-id='text-1'] [data-editable]",
    ) as HTMLElement;
    expect(harness.messagesOfType("block-edit-start")).toHaveLength(1);
    editable.replaceChildren(harness.iframeDocument.createTextNode("Changed"));
    // Chrome blurs a focused element as soon as it stops being editable.
    Object.defineProperty(editable, "contentEditable", {
      set: () => editable.dispatchEvent(new FocusEvent("blur")),
    });
    editable.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(harness.messagesOfType("block-edit-cancel")).toEqual([
      { type: "block-edit-cancel", blockId: "text-1" },
    ]);
    expect(harness.messagesOfType("block-edit-commit")).toEqual([]);
    expect(editable.innerHTML).toBe("Body");
  });

  it("posts richtext edit-start, sync, and commit from parent command", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="richtext-1" data-block-type="richtext" data-block-label="Rich text"><div data-editable data-editable-kind="richtext" data-editable-prop="html"><p>Hi</p></div></div>`,
    );
    openHarnesses.push(harness);

    harness.postFromParent({
      type: "select-block",
      blockId: "richtext-1",
      label: "Rich text",
    });
    harness.dblclickEditable("richtext-1");

    expect(harness.messagesOfType("block-edit-start")).toEqual([
      {
        type: "block-edit-start",
        blockId: "richtext-1",
        editKind: "richtext",
      },
    ]);

    const editable = harness.iframeDocument.querySelector(
      "[data-editable-kind='richtext']",
    ) as HTMLElement;
    editable.innerHTML = "<p>Hello world</p>";
    editable.dispatchEvent(
      new Event("input", { bubbles: true }),
    );
    await wait(250);

    expect(harness.messagesOfType("block-edit-sync").at(-1)).toMatchObject({
      type: "block-edit-sync",
      blockId: "richtext-1",
      prop: "html",
      value: "<p>Hello world</p>",
    });

    harness.postFromParent({ type: "richtext-commit" });

    expect(harness.messagesOfType("block-edit-commit").at(-1)).toMatchObject({
      type: "block-edit-commit",
      blockId: "richtext-1",
      prop: "html",
      value: "<p>Hello world</p>",
    });
  });

  it("cancels richtext edit from parent command", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="richtext-1" data-block-type="richtext"><div data-editable data-editable-kind="richtext" data-editable-prop="html"><p>Original</p></div></div>`,
    );
    openHarnesses.push(harness);

    harness.postFromParent({ type: "select-block", blockId: "richtext-1" });
    harness.dblclickEditable("richtext-1");
    expect(harness.messagesOfType("block-edit-start")).toHaveLength(1);

    const editable = harness.iframeDocument.querySelector(
      "[data-editable-kind='richtext']",
    ) as HTMLElement;
    editable.innerHTML = "<p>Dirty</p>";

    harness.postFromParent({ type: "richtext-cancel" });

    expect(harness.messagesOfType("block-edit-cancel")).toEqual([
      { type: "block-edit-cancel", blockId: "richtext-1" },
    ]);
    expect(editable.innerHTML).toContain("Original");
    expect(harness.messagesOfType("block-edit-commit")).toEqual([]);
  });

  it("posts undo and redo shortcuts when not editing", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="heading-1" data-block-type="heading"><h1 data-editable data-editable-prop="text">Hello</h1></div>`,
    );
    openHarnesses.push(harness);

    harness.iframeWindow.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "z",
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    harness.iframeWindow.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "z",
        metaKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(harness.messagesOfType("builder-shortcut")).toEqual([
      { type: "builder-shortcut", action: "undo" },
      { type: "builder-shortcut", action: "redo" },
    ]);
  });

  it("posts save even while inline editing", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="heading-1" data-block-type="heading"><h1 data-editable data-editable-prop="text">Hello</h1></div>`,
    );
    openHarnesses.push(harness);

    harness.postFromParent({
      type: "select-block",
      blockId: "heading-1",
      label: "Heading",
    });
    harness.dblclickEditable("heading-1");
    await wait(0);

    harness.iframeWindow.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "s",
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(harness.messagesOfType("builder-shortcut")).toEqual([
      { type: "builder-shortcut", action: "save" },
    ]);
  });

  it("keeps native undo during inline edit", async () => {
    const harness = await createEditHarness(
      `<div data-block-id="heading-1" data-block-type="heading"><h1 data-editable data-editable-prop="text">Hello</h1></div>`,
    );
    openHarnesses.push(harness);

    harness.postFromParent({
      type: "select-block",
      blockId: "heading-1",
      label: "Heading",
    });
    harness.dblclickEditable("heading-1");
    await wait(0);

    expect(harness.messagesOfType("block-edit-start")).toEqual([
      { type: "block-edit-start", blockId: "heading-1", editKind: "plain" },
    ]);

    harness.iframeWindow.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "z",
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );

    expect(harness.messagesOfType("builder-shortcut")).toEqual([]);
  });

  async function startRichtextEdit(html: string) {
    const harness = await createEditHarness(
      `<div data-block-id="richtext-1" data-block-type="richtext"><div data-editable data-editable-kind="richtext" data-editable-prop="html">${html}</div></div>`,
    );
    openHarnesses.push(harness);
    harness.postFromParent({ type: "select-block", blockId: "richtext-1" });
    harness.dblclickEditable("richtext-1");
    const editable = harness.iframeDocument.querySelector(
      "[data-editable-kind='richtext']",
    ) as HTMLElement;
    return { harness, editable };
  }

  function pressEscape(element: HTMLElement) {
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  it("commits typed richtext on Escape", async () => {
    const { harness, editable } = await startRichtextEdit("<p>Original</p>");
    editable.innerHTML = "<p>Typed</p>";
    pressEscape(editable);

    expect(harness.messagesOfType("block-edit-cancel")).toEqual([]);
    expect(harness.messagesOfType("block-edit-commit")).toEqual([
      {
        type: "block-edit-commit",
        blockId: "richtext-1",
        prop: "html",
        value: "<p>Typed</p>",
      },
    ]);
    expect(editable.innerHTML).toBe("<p>Typed</p>");
  });

  it("leaves no undo step when Escape ends an unchanged richtext edit", async () => {
    const { harness, editable } = await startRichtextEdit("<p>Original</p>");
    pressEscape(editable);

    expect(harness.messagesOfType("block-edit-commit")).toEqual([]);
    expect(harness.messagesOfType("block-edit-cancel")).toHaveLength(1);
  });

  it("keeps existing link URLs through a richtext edit", async () => {
    const { harness, editable } = await startRichtextEdit(
      '<p><a href="https://a.com">Shop</a> now</p>',
    );
    editable.querySelector("p")!.append("!");
    pressEscape(editable);

    expect(harness.messagesOfType("block-edit-commit")[0]?.value).toBe(
      '<p><a href="https://a.com">Shop</a> now!</p>',
    );
    expect(editable.querySelector("a")!.hasAttribute("href")).toBe(false);
  });

  it("holds the edit and selection while the link field has focus", async () => {
    const { harness, editable } = await startRichtextEdit(
      '<p>Go <a href="https://a.com">Shop</a> now</p>',
    );
    const selection = harness.iframeWindow.getSelection()!;
    const executed: string[] = [];
    harness.iframeDocument.execCommand = (command, _ui, value) => {
      executed.push(`${command} ${value} on ${selection.toString()}`);
      return true;
    };
    selection.collapse(editable.querySelector("a")!.firstChild, 2);
    harness.iframeDocument.dispatchEvent(new Event("selectionchange"));

    harness.postFromParent({
      type: "richtext-link-open",
      blockId: "richtext-1",
    });
    expect(harness.messagesOfType("richtext-link-field")).toEqual([
      {
        type: "richtext-link-field",
        blockId: "richtext-1",
        href: "https://a.com",
      },
    ]);

    editable.dispatchEvent(new FocusEvent("blur"));
    expect(harness.messagesOfType("block-edit-commit")).toEqual([]);

    selection.removeAllRanges();
    harness.postFromParent({
      type: "richtext-format",
      blockId: "richtext-1",
      command: "createLink",
      value: "https://b.com",
    });
    expect(executed.at(-1)).toBe("createLink https://b.com on Shop");

    editable.dispatchEvent(new FocusEvent("blur"));
    expect(harness.messagesOfType("block-edit-commit")).toHaveLength(1);
  });

  it("closes the link field when the user returns to the canvas text", async () => {
    const { harness, editable } = await startRichtextEdit("<p>Original</p>");
    harness.postFromParent({
      type: "richtext-link-open",
      blockId: "richtext-1",
    });
    editable.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    expect(harness.messagesOfType("richtext-link-field").at(-1)?.href).toBe(
      null,
    );
  });

  it.each([
    ["text", "p", "Add your text here.", "Add your text here."],
    ["heading", "h1", "Heading", "Heading"],
    ["heading", "h1", "My title", ""],
  ])("selects starter copy only: %s <%s> %s", async (type, tag, text, selected) => {
    const harness = await createEditHarness(
      `<div data-block-id="b" data-block-type="${type}"><${tag} data-editable data-editable-prop="text">${text}</${tag}></div>`,
    );
    openHarnesses.push(harness);
    harness.dblclickEditable("b");
    await wait(5);

    expect(harness.iframeWindow.getSelection()!.toString()).toBe(selected);
  });

  it("selects richtext starter copy", async () => {
    const { harness } = await startRichtextEdit(
      '<p style="margin:0">Add your text here.</p>',
    );
    expect(harness.iframeWindow.getSelection()!.toString()).toBe(
      "Add your text here.",
    );
  });
});

describe("canvas drop indicator", () => {
  async function dragOverCanvas(
    bodyHtml: string,
    rects: Record<string, [number, number, number, number]>,
    drag: { dragKind: string; clientX: number; clientY: number },
  ) {
    const harness = await createEditHarness(bodyHtml);
    openHarnesses.push(harness);
    const { iframeDocument } = harness;
    iframeDocument.elementFromPoint = () => null;
    for (const [selector, rect] of Object.entries(rects)) {
      iframeDocument.querySelector(selector)!.getBoundingClientRect = () =>
        new DOMRect(...rect);
    }

    harness.postFromParent({ type: "select-block", blockId: null });
    harness.postFromParent({ type: "canvas-palette-drag-start", ...drag });

    const indicator = iframeDocument.querySelector<HTMLElement>(
      ".canvas-bridge-drop-indicator",
    )!;
    const { display, left, top, width, height } = indicator.style;
    return {
      display,
      left,
      top,
      width,
      height,
      isVerticalBar: indicator.classList.contains(
        "canvas-bridge-drop-indicator-vertical",
      ),
    };
  }

  const twoSections = `<div data-canvas-body><div data-layout-role="section" data-block-id="s1"></div><div data-layout-role="section" data-block-id="s2"></div></div>`;
  const sectionRects: Record<string, [number, number, number, number]> = {
    "[data-block-id=s1]": [10, 0, 200, 100],
    "[data-block-id=s2]": [10, 100, 200, 100],
  };

  it("draws a line above the next section, and below the last one", async () => {
    const line = {
      display: "flex",
      left: "10px",
      width: "200px",
      height: "14px",
      isVerticalBar: false,
    };

    expect(
      await dragOverCanvas(twoSections, sectionRects, {
        dragKind: "section",
        clientX: 50,
        clientY: 90,
      }),
    ).toEqual({ ...line, top: "93px" });
    expect(
      await dragOverCanvas(twoSections, sectionRects, {
        dragKind: "section",
        clientX: 50,
        clientY: 190,
      }),
    ).toEqual({ ...line, top: "194px" });
  });

  it("draws the line at the top edge of an empty body", async () => {
    expect(
      await dragOverCanvas(
        "<div data-canvas-body></div>",
        { "[data-canvas-body]": [10, 20, 200, 300] },
        { dragKind: "section", clientX: 50, clientY: 90 },
      ),
    ).toMatchObject({ top: "14px", left: "10px", isVerticalBar: false });
  });

  it("centres the line in an empty column", async () => {
    expect(
      await dragOverCanvas(
        `<div data-canvas-body><div data-layout-role="column" data-block-id="c1"></div></div>`,
        { "[data-block-id=c1]": [10, 20, 200, 100] },
        { dragKind: "content", clientX: 50, clientY: 90 },
      ),
    ).toMatchObject({ top: "63px", left: "10px", isVerticalBar: false });
  });

  it("draws a bar between columns", async () => {
    expect(
      await dragOverCanvas(
        `<div data-canvas-body><div data-layout-role="row" data-block-id="r1"><div data-layout-role="column" data-block-id="c1"></div><div data-layout-role="column" data-block-id="c2"></div></div></div>`,
        {
          "[data-block-id=r1]": [0, 20, 200, 80],
          "[data-block-id=c1]": [0, 20, 100, 80],
          "[data-block-id=c2]": [100, 20, 100, 80],
        },
        { dragKind: "column", clientX: 90, clientY: 50 },
      ),
    ).toEqual({
      display: "flex",
      left: "93px",
      top: "20px",
      width: "14px",
      height: "80px",
      isVerticalBar: true,
    });
  });
});
