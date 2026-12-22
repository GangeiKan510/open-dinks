import { HostTheme } from "@/components/host-theme";
import { loadSessionBoardTheme } from "@/lib/host-theme-server";

export default async function SessionTokenLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const theme = await loadSessionBoardTheme(token);
  return <HostTheme theme={theme}>{children}</HostTheme>;
}
