"use client";

import { usePathname } from "next/navigation";
import Icon from "./icons";

export default function CopilotTrigger() {
  const pathname = usePathname();
  if (pathname === "/dashboard/insights") return null;

  return (
    <button
      type="button"
      aria-label="Open Saylani AI assistant"
      onClick={() => window.dispatchEvent(new Event("saylani:open-insight"))}
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#d8ead1] bg-[#f7fcf5] px-3 text-xs font-bold text-[#276431] transition hover:border-[#b5d9aa] hover:bg-[#edf6e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61bb46]"
    >
      <Icon name="spark" size={16} />
      <span className="max-[600px]:hidden">Saylani AI</span>
      <span className="min-[601px]:hidden">AI</span>
    </button>
  );
}
