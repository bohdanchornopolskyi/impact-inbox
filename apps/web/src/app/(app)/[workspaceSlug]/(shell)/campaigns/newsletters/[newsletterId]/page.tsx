import { NewsletterDetailView } from "@/components/newsletters/newsletter-detail-view";

type PageProps = {
  params: Promise<{ newsletterId: string }>;
};

export default async function NewsletterDetailPage({ params }: PageProps) {
  const { newsletterId } = await params;
  return <NewsletterDetailView newsletterId={newsletterId} />;
}
