import {
  formatPhysicalAddress,
  type PhysicalAddressData,
} from "../schemas/physical-address";
import type { ContentBlock } from "../schemas/template/blocks/content";
import type { TemplateContentData } from "../schemas/template/content";
import { FOOTER_ADDRESS_PROMPT } from "../constants/template";
import { collectBlockTexts } from "./merge-tag-scan";
import { extractMergeTagNames, resolveMergeTagsInText } from "./merge-tags";
import { walkContentBlocks } from "./walk-content-blocks";

// Saved templates and library modules still contain the two sample addresses.
const PLACEHOLDER_ADDRESSES: ReadonlySet<string> = new Set([
  FOOTER_ADDRESS_PROMPT,
  "123 Main St, City, ST 12345",
  "214 Mill Street, Portland, OR 97209",
]);

export function isPlaceholderAddress(address: string | undefined): boolean {
  return PLACEHOLDER_ADDRESSES.has(address?.trim() ?? "");
}

export function isUsableAddress(address: string): boolean {
  return address.trim() !== "" && !isPlaceholderAddress(address);
}

/** An address typed in a footer, which counts even when the workspace has none. */
export function hasOwnPostalAddress(content: TemplateContentData): boolean {
  let hasAddress = false;
  walkContentBlocks(content, ({ block }) => {
    if (block.type !== "footer") {
      return;
    }
    const address = block.props.address ?? "";
    hasAddress ||=
      !extractMergeTagNames(address).includes("physicalAddress") &&
      isUsableAddress(resolveMergeTagsInText(address, {}));
  });
  return hasAddress;
}

export function footerAddressFor(
  physicalAddress: PhysicalAddressData | null | undefined,
): string {
  return formatPhysicalAddress(physicalAddress) || FOOTER_ADDRESS_PROMPT;
}

/** Replaces a footer's placeholder address and leaves any other block as is. */
export function fillPlaceholderAddress<T extends ContentBlock>(
  block: T,
  physicalAddress: PhysicalAddressData | null | undefined,
): T {
  if (block.type !== "footer" || !isPlaceholderAddress(block.props.address)) {
    return block;
  }
  return {
    ...block,
    props: { ...block.props, address: footerAddressFor(physicalAddress) },
  };
}

export type EmailCompliance = {
  hasUnsubscribeLink: boolean;
  postalAddress: {
    status: "ok" | "missing" | "placeholder";
    address: string;
    footerId?: string;
  };
};

/** Reads the unsubscribe link and postal address the email body really contains. */
export function checkEmailCompliance(
  content: TemplateContentData,
  physicalAddress: PhysicalAddressData | null | undefined,
): EmailCompliance {
  const workspaceAddress = formatPhysicalAddress(physicalAddress);
  const footers: { id: string; address: string }[] = [];
  let hasUnsubscribeLink = false;
  let hasAddressTag = false;

  walkContentBlocks(content, ({ block }) => {
    const tags = collectBlockTexts(block).flatMap(extractMergeTagNames);
    hasUnsubscribeLink ||= tags.includes("unsubscribeUrl");
    hasAddressTag ||= tags.includes("physicalAddress");

    if (block.type === "footer") {
      hasUnsubscribeLink ||= Boolean(block.props.unsubscribeUrl);
      footers.push({
        id: block.id,
        address: resolveMergeTagsInText(block.props.address ?? "", {
          physicalAddress: workspaceAddress,
        }).trim(),
      });
    }
  });

  const placeholder = footers.find(({ address }) =>
    isPlaceholderAddress(address),
  );
  const footer =
    placeholder ?? footers.find(({ address }) => address) ?? footers[0];
  const address = footer?.address || (hasAddressTag ? workspaceAddress : "");

  return {
    hasUnsubscribeLink,
    postalAddress: {
      status: placeholder ? "placeholder" : address ? "ok" : "missing",
      address,
      footerId: footer?.id,
    },
  };
}
