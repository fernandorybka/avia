import { PerformanceList } from "@/components/bordero/PerformanceList";
import { getBorderoData } from "@/services/bordero-services";

export default async function BorderoPage() {
  const { shows, performances } = await getBorderoData();
  return <PerformanceList shows={shows} performances={performances} />;
}
