import { TemplateResultsView } from "@/components/analytics/template-results-view";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function TemplateResultsPage({ params }: PageProps) {
  const { id } = await params;
  return <TemplateResultsView templateId={id} />;
}
