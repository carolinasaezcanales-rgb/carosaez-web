import { CampaignPage, campaignMetadata } from "@/components/campaign/campaign-page";

const PATH = "/black-friday" as const;

export const generateMetadata = () => campaignMetadata(PATH, "Black Friday");

export default function BlackFridayPage() {
  return <CampaignPage path={PATH} />;
}
