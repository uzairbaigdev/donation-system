import {Suspense,type ReactNode} from "react";
import DashboardSkeleton from '@/components/dashboard/dashboard-skeleton';
import AdminShell from "@/components/dashboard/admin-shell";
import { verifyUserSession, SESSION_COOKIE_NAME } from "@/lib/session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isCurrentLoginSession, isRetryableDatabaseLookupError } from "@/lib/admin-accounts";

export const metadata = {
<<<<<<< HEAD
  title: "Dashboard | Donation Manager",
=======
  title: "Dashboard | Saylani Donation Manager",
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  description: "Monthly donation reports and field operations dashboard.",
};

export default function DashboardLayout({children}:{children:ReactNode}) {
  return <Suspense fallback={<div className="p-6"><DashboardSkeleton/></div>}><AuthenticatedDashboard>{children}</AuthenticatedDashboard></Suspense>;
}

async function AuthenticatedDashboard({ children }: { children: ReactNode }) {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session) redirect("/sign-in");
  let currentSession = false;
  try {
    currentSession = await isCurrentLoginSession(session);
  } catch (error) {
    if (!isRetryableDatabaseLookupError(error)) throw error;
    return (
      <main className="grid min-h-[60vh] place-items-center bg-[#f6f8f4] p-6">
        <section role="alert" className="w-full max-w-lg rounded-2xl border border-[#e3ebe0] bg-white p-6 shadow-sm">
          <h1 className="text-lg font-bold text-[#203526]">Dashboard temporarily unavailable</h1>
          <p className="mt-2 text-sm leading-6 text-[#647367]">The database connection could not be reached right now, so your account could not be verified. Your session was not changed. Please try again in a moment.</p>
          <a href="/dashboard" className="mt-5 inline-flex h-10 items-center rounded-lg bg-[#276431] px-4 text-sm font-bold text-white hover:bg-[#1e5228]">Try again</a>
        </section>
      </main>
    );
  }
  if (!currentSession) redirect("/sign-in");

  return (
    <AdminShell
      canManageAdmins={session.role === "super_admin"}
      userName={session.name}
      userRole={session.role}
    >
      <Suspense fallback={<DashboardSkeleton/>}>{children}</Suspense>
    </AdminShell>
  );
}
