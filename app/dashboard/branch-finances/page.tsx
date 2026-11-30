import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import BranchFinanceManagement from "@/components/dashboard/branch-finance-management";
import PageHeading from "@/components/dashboard/page-heading";
import { getBranchFinanceDetails, listBranchFinanceMonths, listBranchFinanceOptions } from "@/lib/branch-finance";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";
import { isCurrentLoginSession } from "@/lib/admin-accounts";

export default async function BranchFinancesPage({ searchParams }: { searchParams: Promise<{ month?: string; branchId?: string }> }) {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || !await isCurrentLoginSession(session)) redirect("/sign-in");
  if (session.role !== "super_admin") redirect("/dashboard");

  const params = await searchParams;
  const branches = await listBranchFinanceOptions();
  const requestedBranchId = typeof params.branchId === "string" ? params.branchId : "";
  const branch = branches.find(item => item.branch_id === requestedBranchId) ?? branches[0] ?? null;
  const months = branch ? await listBranchFinanceMonths(branch.branch_id) : [];
  const requestedMonth = typeof params.month === "string" ? params.month : "all";
  const month = requestedMonth === "all" || months.includes(requestedMonth) ? requestedMonth : "all";
  const detail = branch ? await getBranchFinanceDetails(branch.branch_id, month) : null;
  const entryMonth = month === "all" ? months[0] ?? new Date().toISOString().slice(0, 7) : month;

  return <div className="space-y-6">
    <PageHeading eyebrow="Super Admin · Network finance" title="Branch Costs & Profit" description="Select a branch to review its donations, operating costs, and other database-backed details." />
    <BranchFinanceManagement branches={branches} branch={branch} detail={detail} months={months} month={month} entryMonth={entryMonth}/>
  </div>;
}
