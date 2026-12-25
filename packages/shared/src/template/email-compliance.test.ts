import { describe, expect, it } from "vitest";
import { FOOTER_ADDRESS_PROMPT } from "../constants/template";
import type { ContentBlock } from "../schemas/template/blocks/content";
import type { TemplateContentData } from "../schemas/template/content";
import { createContentBlock, createEmptyTemplateContent } from "./create-block";
import {
  checkEmailCompliance,
  hasOwnPostalAddress,
  isUsableAddress,
} from "./email-compliance";
import { getPlatformStarterByName } from "./module-starters";
import { addContentBlock, insertModuleSection } from "./tree-ops";

const workspaceAddress = {
  streetLine1: "9 Harbour Road",
  streetLine2: "",
  city: "Austin",
  state: "TX",
  postalCode: "78701",
  country: "",
};
const formattedAddress = "9 Harbour Road\nAustin, TX 78701";

function emailWith(...blocks: ContentBlock[]): TemplateContentData {
  const content = createEmptyTemplateContent();
  content.body[0]!.children[0]!.children[0]!.children = blocks;
  return content;
}

function footer(props: Record<string, unknown>): ContentBlock {
  return { ...createContentBlock("footer"), props } as ContentBlock;
}

function text(value: string): ContentBlock {
  return { ...createContentBlock("text"), props: { text: value } } as ContentBlock;
}

function addressesIn(content: TemplateContentData): (string | undefined)[] {
  return content.body.flatMap((section) =>
    section.children.flatMap((row) =>
      row.children.flatMap((column) =>
        column.children.flatMap((block) =>
          block.type === "footer" ? [block.props.address] : [],
        ),
      ),
    ),
  );
}

describe("isUsableAddress", () => {
  it.each([
    [formattedAddress, true],
    ["", false],
    [" \n ", false],
    [` ${FOOTER_ADDRESS_PROMPT} `, false],
  ])("%j is %s", (address, expected) => {
    expect(isUsableAddress(address)).toBe(expected);
  });
});

describe("hasOwnPostalAddress", () => {
  const real = footer({ address: "5 Real Street, Leeds" });
  const placeholder = footer({ address: FOOTER_ADDRESS_PROMPT });

  it.each([
    ["a typed address", [real], true],
    ["a typed address next to a placeholder", [placeholder, real], true],
    ["a placeholder", [placeholder], false],
    ["the address tag", [footer({ address: "{{physicalAddress}}" })], false],
    ["only an unfilled tag", [footer({ address: "{{city}}" })], false],
    ["an empty footer", [footer({ address: " " })], false],
    ["an address outside a footer", [text("5 Real Street, Leeds")], false],
  ])("%s", (_name, blocks, expected) => {
    expect(hasOwnPostalAddress(emailWith(...blocks))).toBe(expected);
  });
});

describe("checkEmailCompliance", () => {
  it("ignores the stored toggle and the subject when looking for the link", () => {
    const content = emailWith(footer({ unsubscribeUrl: "" }));
    content.settings.unsubscribeInFooter = true;
    content.settings.subject = "{{unsubscribeUrl}} {{physicalAddress}}";

    expect(checkEmailCompliance(content, workspaceAddress)).toMatchObject({
      hasUnsubscribeLink: false,
      postalAddress: { status: "missing" },
    });
  });

  it.each([
    ["footer tag", footer({ unsubscribeUrl: "{{unsubscribeUrl}}" })],
    ["footer URL", footer({ unsubscribeUrl: "https://acme.test/leave" })],
    [
      "footer link",
      footer({ links: [{ text: "Leave", href: "{{unsubscribeUrl}}" }] }),
    ],
    [
      "rich text link",
      {
        ...createContentBlock("richtext"),
        props: { html: '<a href="{{unsubscribeUrl}}">Leave</a>' },
      } as ContentBlock,
    ],
  ])("finds an unsubscribe link in a %s", (_label, block) => {
    expect(
      checkEmailCompliance(emailWith(block), null).hasUnsubscribeLink,
    ).toBe(true);
  });

  it.each([
    [FOOTER_ADDRESS_PROMPT, "placeholder"],
    ["123 Main St, City, ST 12345", "placeholder"],
    [" 214 Mill Street, Portland, OR 97209 ", "placeholder"],
    ["  ", "missing"],
    ["5 Real Street, Leeds", "ok"],
  ])("reports the footer address %j as %s", (address, status) => {
    expect(
      checkEmailCompliance(emailWith(footer({ address })), null).postalAddress
        .status,
    ).toBe(status);
  });

  it("points at the placeholder footer even when another one is real", () => {
    const real = footer({ address: "5 Real Street, Leeds" });
    const fake = footer({ address: FOOTER_ADDRESS_PROMPT });

    expect(
      checkEmailCompliance(emailWith(real, fake), null).postalAddress,
    ).toEqual({
      status: "placeholder",
      address: FOOTER_ADDRESS_PROMPT,
      footerId: fake.id,
    });
  });

  it.each([
    ["footer", footer({ address: "{{physicalAddress}}" })],
    ["text block", text("{{physicalAddress}}")],
  ])("resolves the address tag in a %s from the workspace", (_label, block) => {
    const content = emailWith(block);

    expect(
      checkEmailCompliance(content, workspaceAddress).postalAddress,
    ).toMatchObject({ status: "ok", address: formattedAddress });
    expect(checkEmailCompliance(content, null).postalAddress.status).toBe(
      "missing",
    );
  });
});

describe("new footers", () => {
  const blank = createEmptyTemplateContent();
  const columnId = blank.body[0]!.children[0]!.children[0]!.id;

  it.each([
    [workspaceAddress, formattedAddress, "ok"],
    [null, FOOTER_ADDRESS_PROMPT, "placeholder"],
  ])("uses the workspace address or a prompt (%#)", (address, shown, status) => {
    const { content } = addContentBlock(
      blank,
      columnId,
      "footer",
      undefined,
      null,
      address,
    );

    expect(addressesIn(content)).toEqual([shown]);
    expect(checkEmailCompliance(content, address)).toMatchObject({
      hasUnsubscribeLink: true,
      postalAddress: { status },
    });
  });

  it.each(["Footer", "Utility Footer", "Footer Nav"])(
    "fills the %s starter from the workspace",
    (name) => {
      const starter = getPlatformStarterByName(name, {
        workspaceName: "Acme",
        physicalAddress: workspaceAddress,
      })!;
      const { content } = insertModuleSection(blank, starter.content);

      expect(addressesIn(content)).toEqual([formattedAddress]);
    },
  );

  it("replaces a sample address saved in the library but keeps a real one", () => {
    const insert = (address: string) => {
      const saved = emailWith(footer({ address })).body[0]!;
      return addressesIn(
        insertModuleSection(blank, saved, undefined, workspaceAddress).content,
      );
    };

    expect(insert("214 Mill Street, Portland, OR 97209")).toEqual([
      formattedAddress,
    ]);
    expect(insert("5 Real Street, Leeds")).toEqual(["5 Real Street, Leeds"]);
  });
});
