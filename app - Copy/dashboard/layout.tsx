import type { ReactNode } from "react";
import AdminShell from "@/components/dashboard/admin-shell";
import { verifyUserSession, SESSION_COOKIE_NAME } from "@/lib/session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isActiveLoginAccount } from "@/lib/admin-accounts";

export const metadata = {
<<<<<<< HEAD
  title: "Dashboard | Donation Manager",
=======
  title: "Dashboard | Saylani Donation Manager",
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  description: "Sadqa box collections and operations demo dashboard.",
};

export const instant = false;

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || !await isActiveLoginAccount(session.userId)) {
    redirect("/sign-in");
  }

  return (
    <AdminShell
      canManageAdmins={session.role === "super_admin"}
      userName={session.name}
      userRole={session.role}
    >
      {children}
    </AdminShell>
  );
}
