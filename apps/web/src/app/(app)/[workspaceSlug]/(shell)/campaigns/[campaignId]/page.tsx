import { CampaignDetailView } from "@/components/campaigns/campaign-detail-view";

type PageProps = {
  params: Promise<{ campaignId: string }>;
};

export default async function CampaignDetailPage({ params }: PageProps) {
  const { campaignId } = await params;
  return <CampaignDetailView campaignId={campaignId} />;
}
