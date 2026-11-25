import { getSession } from "@/lib/auth";
import { AccountBar } from "@/components/account-bar";
import { BottomNav } from "@/components/bottom-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const person = await getSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <AccountBar person={person} />
      <main className="flex flex-1 flex-col overflow-y-auto">{children}</main>
      <BottomNav person={person} />
    </div>
  );
}
