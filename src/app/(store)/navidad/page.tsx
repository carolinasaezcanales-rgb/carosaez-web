import { CampaignPage, campaignMetadata } from "@/components/campaign/campaign-page";

const PATH = "/navidad" as const;

export const generateMetadata = () => campaignMetadata(PATH, "Navidad");

export default function NavidadPage() {
  return <CampaignPage path={PATH} />;
}
