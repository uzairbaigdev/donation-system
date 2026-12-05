import RankingBoard from "@/components/dashboard/ranking-board";
import type { CollectionCompetitionData } from "@/lib/collection-competition";

type CompetitionRole = "super_admin" | "admin" | "city_manager" | "inquiry_officer";

export default function CollectionCompetition({
  data,
  role,
}: {
  data: CollectionCompetitionData;
  role: CompetitionRole;
}) {
  const levels = [
    ...(role === "super_admin"
      ? [{ title: "City competition", label: "City collection champions", entries: data.cities }]
      : []),
    { title: "Branch competition", label: "Branch collection champions", entries: data.branches },
    ...(role !== "inquiry_officer"
      ? [{ title: "Area competition", label: "Area collection champions", entries: data.areas }]
      : []),
  ];

  return (
    <section aria-labelledby="collection-competition-title" className="mb-6">
      <div className="mb-4">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#588046]">Monthly performance</p>
        <h2 id="collection-competition-title" className="mt-1 text-xl font-extrabold text-[#203526]">Collection competition</h2>
        <p className="mt-1 text-sm text-[#718073]">Ranked by verified collection amount this month. Only active branches and areas compete.</p>
      </div>
      <div className={`grid items-start gap-5 ${levels.length === 3 ? "xl:grid-cols-3" : levels.length === 2 ? "lg:grid-cols-2" : "grid-cols-1"}`}>
        {levels.map(level => (
          <div key={level.title}>
            <h3 className="mb-2 text-sm font-bold text-[#344639]">{level.title}</h3>
            <RankingBoard
              entries={level.entries}
              label={level.label}
              maxVisibleEntries={role === "super_admin" ? 10 : undefined}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
