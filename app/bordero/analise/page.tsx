import { BorderoAnalysis } from "@/components/bordero/BorderoAnalysis";
import { getBorderoData } from "@/services/bordero-services";

export default async function BorderoAnalysisPage() {
  const { shows, performances } = await getBorderoData();
  return <BorderoAnalysis shows={shows} performances={performances} />;
}
