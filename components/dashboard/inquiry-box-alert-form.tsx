"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { fetchResponse } from "@/lib/client-request";

export default function InquiryBoxAlertForm({ boxId }: { boxId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetchResponse("/api/dashboard/inquiry/boxes/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boxId,
          severity: data.get("severity"),
          alertType: data.get("alertType"),
          alertMessage: data.get("alertMessage"),
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not add this alert.");
      form.reset();
      setOpen(false);
      setMessage("Alert added. This box is now marked for attention.");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not add this alert.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="mt-3 max-w-sm">
    <button type="button" aria-expanded={open} onClick={() => { setOpen(current => !current); setError(""); }} className="rounded-lg border border-[#d5e4d0] bg-white px-3 py-2 text-xs font-semibold text-[#276431] hover:bg-[#f5faf2]">
      {open ? "Close alert form" : "+ Add attention alert"}
    </button>
    {open && <form onSubmit={submit} className="mt-2 grid gap-2 rounded-xl border border-[#e3ebe0] bg-[#fbfcf9] p-3">
      <label className="grid gap-1 text-xs font-semibold text-[#536455]">Severity
        <select name="severity" defaultValue="medium" required className="h-9 rounded-lg border border-[#dce8dc] bg-white px-2 text-xs font-normal text-[#203526]">
          <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs font-semibold text-[#536455]">Alert type
        <input name="alertType" required minLength={2} maxLength={80} placeholder="For example, damaged lock" className="h-9 rounded-lg border border-[#dce8dc] bg-white px-2 text-xs font-normal text-[#203526]" />
      </label>
      <label className="grid gap-1 text-xs font-semibold text-[#536455]">What needs attention?
        <textarea name="alertMessage" required minLength={5} maxLength={2000} rows={3} placeholder="Describe the issue so the responsible team can follow up." className="resize-y rounded-lg border border-[#dce8dc] bg-white p-2 text-xs font-normal text-[#203526]" />
      </label>
      {error && <p role="alert" className="rounded-lg bg-[#fbeceb] p-2 text-xs text-[#913a34]">{error}</p>}
      <button type="submit" disabled={saving} className="h-9 rounded-lg bg-[#276431] px-3 text-xs font-bold text-white disabled:cursor-wait disabled:opacity-60">{saving ? "Saving alert…" : "Save alert"}</button>
    </form>}
    {message && <p role="status" className="mt-2 text-xs text-[#276431]">{message}</p>}
  </div>;
}
