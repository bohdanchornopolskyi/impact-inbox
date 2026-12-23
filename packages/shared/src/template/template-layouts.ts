import type { SectionBlock } from "../schemas/template/blocks/layout";
import type { TemplateContentData } from "../schemas/template/content";
import { adoptTemplateStyles } from "./adopt-template-styles";
import { createEmptyTemplateContent } from "./create-block";
import {
  createCtaBackgroundStarterModule,
  createFeatureRowStarterModule,
  createFooterStarterModule,
  createHeaderStarterModule,
  createHeroStarterModule,
  createLogoHeaderStarterModule,
  createPostsGridStarterModule,
  createTestimonialStarterModule,
  createTwoColumnStarterModule,
  createWelcomeIntroSection,
  type ModulePrefillContext,
} from "./email-section-starters";

type SectionBuilder = (ctx: ModulePrefillContext) => SectionBlock;

const LAYOUT_SECTIONS = {
  welcome: [
    createLogoHeaderStarterModule,
    createWelcomeIntroSection,
    createFeatureRowStarterModule,
    createFooterStarterModule,
  ],
  newsletter: [
    createLogoHeaderStarterModule,
    createFeatureRowStarterModule,
    createPostsGridStarterModule,
    createFooterStarterModule,
  ],
  launch: [
    createLogoHeaderStarterModule,
    createHeroStarterModule,
    createTwoColumnStarterModule,
    createFooterStarterModule,
  ],
  promotion: [
    createHeaderStarterModule,
    createCtaBackgroundStarterModule,
    createTwoColumnStarterModule,
    createTestimonialStarterModule,
    createFooterStarterModule,
  ],
} satisfies Record<string, SectionBuilder[]>;

export type TemplateLayoutId = keyof typeof LAYOUT_SECTIONS;

export const TEMPLATE_LAYOUTS: ReadonlyArray<{
  id: TemplateLayoutId;
  label: string;
}> = [
  { id: "welcome", label: "Welcome" },
  { id: "newsletter", label: "Newsletter" },
  { id: "launch", label: "Product launch" },
  { id: "promotion", label: "Promotion" },
];

export function createTemplateLayoutContent(
  layoutId: TemplateLayoutId,
  ctx: ModulePrefillContext,
): TemplateContentData {
  const content = createEmptyTemplateContent(ctx.brandKit);
  return {
    ...content,
    body: LAYOUT_SECTIONS[layoutId].map((build) =>
      adoptTemplateStyles(build(ctx), content.settings, ctx.brandKit),
    ),
  };
}
