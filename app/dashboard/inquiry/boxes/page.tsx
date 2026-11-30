import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import PageHeading from "@/components/dashboard/page-heading";
import InquiryBoxAlertForm from "@/components/dashboard/inquiry-box-alert-form";
import { isCurrentLoginSession } from "@/lib/admin-accounts";
import { listInquiryBoxAttention, type InquiryBoxAlert } from "@/lib/inquiry-box-attention";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";

function isAttentionStatus(status: string) {
  return ["damaged", "under review"].includes(status.trim().toLowerCase());
}

function alertTone(severity: InquiryBoxAlert["severity"]) {
  if (severity === "critical" || severity === "high") return "border-red-200 bg-red-50 text-red-900";
  if (severity === "medium") return "border-amber-200 bg-amber-50 text-amber-950";
  return "border-sky-200 bg-sky-50 text-sky-950";
}

export default async function InquiryDonationBoxesPage() {
  await connection();
  const cookieStore = await cookies();
  const session = verifyUserSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session || session.role !== "inquiry_officer" || !await isCurrentLoginSession(session)) redirect("/sign-in");
  if (!session.cityId) redirect("/sign-in");

  const boxes = await listInquiryBoxAttention(session.userId, session.cityId);
  const openAlerts = boxes.reduce((count, box) => count + box.alerts.filter(alert => alert.status !== "resolved").length, 0);
  const conditionReportCount = boxes.reduce((count, box) => count + box.condition_reports.length, 0);
  const attentionBoxes = boxes.filter(box => isAttentionStatus(box.box_status) || box.alerts.some(alert => alert.status !== "resolved"));

  return <div className="space-y-6">
    <PageHeading eyebrow="Inquiry Officer · Assigned area operations" title="Donation Boxes & Alerts" description="Review every donation box in your active assigned areas, identify boxes that need attention, and inspect their alerts." />

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Assigned donation box summary">
      {[
        { label: "Donation boxes", value: boxes.length, note: "All boxes in your active assigned areas" },
        { label: "Need attention", value: attentionBoxes.length, note: "Damaged, under review, or with an unresolved alert" },
        { label: "Open alerts", value: openAlerts, note: "Open or acknowledged box alerts" },
        { label: "Rider condition reports", value: conditionReportCount, note: "Reports submitted from Rider tasks" },
      ].map(metric => <article key={metric.label} className="rounded-2xl border border-[#e3ebe0] bg-white p-5 shadow-[0_3px_14px_rgba(28,52,33,.035)]">
        <p className="text-xs font-bold uppercase tracking-wide text-[#718073]">{metric.label}</p>
        <p className="mt-3 text-2xl font-extrabold tracking-tight text-[#203526]">{metric.value.toLocaleString()}</p>
        <p className="mt-1 text-xs text-[#819176]">{metric.note}</p>
      </article>)}
    </section>

    <section className="overflow-hidden rounded-2xl border border-[#e3ebe0] bg-white shadow-[0_3px_14px_rgba(28,52,33,.035)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e9efe7] p-5">
        <div><h2 className="text-lg font-bold text-[#203526]">Boxes in your assigned areas</h2><p className="mt-1 text-sm text-[#718073]">Box records are limited to your assigned city and active areas.</p></div>
        <Link href="/dashboard/inquiry/routes" className="rounded-lg bg-[#edf5e7] px-4 py-2.5 text-sm font-semibold text-[#276431] hover:bg-[#e3f0dc]">Open Route Planner</Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-[#f8faf7] text-[10px] font-bold uppercase tracking-wide text-[#718073]"><tr>{["Box", "Area", "Branch", "Location", "Status", "Last verified", "Attention & alerts"].map(title => <th key={title} scope="col" className="px-4 py-3.5">{title}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#edf1eb]">
            {boxes.map(box => {
              const unresolved = box.alerts.filter(alert => alert.status !== "resolved");
              const needsAttention = isAttentionStatus(box.box_status) || unresolved.length > 0;
              return <tr key={box.box_id} className="align-top hover:bg-[#fbfcf9]">
                <th scope="row" className="whitespace-nowrap px-4 py-4 font-bold text-[#203526]">{box.box_id}<span className="mt-1 block text-xs font-normal text-[#718073]">{box.location_type}</span></th>
                <td className="px-4 py-4 text-[#536455]">{box.area_name}</td>
                <td className="px-4 py-4 text-[#536455]">{box.branch_names.length ? box.branch_names.join(", ") : "Not assigned"}</td>
                <td className="max-w-64 px-4 py-4 text-[#536455]">{box.location_description}{box.assigned_rider && <span className="mt-1 block text-xs text-[#819176]">Rider: {box.assigned_rider}</span>}</td>
                <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${needsAttention ? "bg-amber-100 text-amber-900" : "bg-[#edf6e9] text-[#276431]"}`}>{box.box_status}</span>{needsAttention && <span className="mt-1 block text-[10px] font-bold uppercase tracking-wide text-[#a9483f]">Needs attention</span>}</td>
                <td className="whitespace-nowrap px-4 py-4 text-[#536455]">{box.last_verified_date ?? "Not recorded"}</td>
                <td className="px-4 py-4">
                  {box.alerts.length ? <details className="max-w-sm">
                    <summary className="cursor-pointer font-semibold text-[#276431]">{unresolved.length ? `${unresolved.length} open · ` : ""}{box.alerts.length} alert{box.alerts.length === 1 ? "" : "s"}</summary>
                    <div className="mt-3 space-y-2">
                      {box.alerts.map(alert => <article key={alert.flag_id} className={`rounded-lg border p-3 ${alertTone(alert.severity)}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold">{alert.severity.toUpperCase()} · {alert.alert_type}</p><span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold uppercase">{alert.status}</span></div>
                        <p className="mt-1 text-xs leading-5">{alert.alert_message}</p>
                        <p className="mt-2 text-[10px] opacity-75">{alert.created_at}{alert.flagged_by ? ` · Reported by ${alert.flagged_by}` : ""}</p>
                      </article>)}
                    </div>
                  </details> : <span className="text-xs text-[#819176]">{needsAttention ? "Box status requires attention; no alert details recorded." : "No alerts recorded"}</span>}
                  {box.condition_reports.length > 0 && <details className="mt-2 max-w-sm">
                    <summary className="cursor-pointer text-xs font-semibold text-[#355c78]">{box.condition_reports.length} Rider condition report{box.condition_reports.length === 1 ? "" : "s"}</summary>
                    <div className="mt-2 space-y-2">
                      {box.condition_reports.map(report => <article key={report.report_id} className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sky-950">
                        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold">{report.condition_status}</p><time className="text-[10px] opacity-75">{report.reported_at}</time></div>
                        {report.condition_note && <p className="mt-1 text-xs leading-5">{report.condition_note}</p>}
                        <p className="mt-2 text-[10px] opacity-75">Rider: {report.rider_name ?? "Unknown"}{report.reported_by ? ` · Submitted by ${report.reported_by}` : ""}</p>
                      </article>)}
                    </div>
                  </details>}
                  <InquiryBoxAlertForm boxId={box.box_id}/>
                </td>
              </tr>;
            })}
            {!boxes.length && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-[#718073]">No donation boxes are registered in your active assigned areas yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="border-t border-[#e9efe7] bg-[#fbfcf9] px-5 py-3 text-xs leading-5 text-[#718073]">Resolved alerts remain visible here as history. Box status warnings include Damaged and Under Review records.</div>
    </section>
  </div>;
}
