import { HostTheme } from "@/components/host-theme";
import { loadUmpireBoardTheme } from "@/lib/host-theme-server";

export default async function TournamentUmpireLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const theme = await loadUmpireBoardTheme(token);
  return <HostTheme theme={theme}>{children}</HostTheme>;
}
