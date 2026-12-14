import { headers } from "next/headers";

import { AdminShell } from "@/components/admin/admin-shell";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = {
  title: { default: "Newsroom | Sauti Mtaani News", template: "%s | Newsroom" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? "";
  if (pathname === "/admin/login" || pathname === "/admin/forgot-password") {
    return <>{children}</>;
  }

  const user = await getSessionUser();
  if (!user) return <>{children}</>;

  return <AdminShell user={user}>{children}</AdminShell>;
}
