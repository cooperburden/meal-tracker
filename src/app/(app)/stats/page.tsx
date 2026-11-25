import { getSession } from "@/lib/auth";
import { getStatsData } from "@/lib/stats-data";
import { StatsView } from "@/components/stats/stats-view";

export default async function StatsPage() {
  const [person, data] = await Promise.all([getSession(), getStatsData()]);
  return <StatsView data={data} isLoggedIn={!!person} />;
}
