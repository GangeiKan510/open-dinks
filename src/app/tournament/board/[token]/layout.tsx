import { HostTheme } from "@/components/host-theme";
import { loadTournamentBoardTheme } from "@/lib/host-theme-server";

export default async function TournamentBoardTokenLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const theme = await loadTournamentBoardTheme(token);
  return <HostTheme theme={theme}>{children}</HostTheme>;
}
