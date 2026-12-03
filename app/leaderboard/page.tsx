import Link from "next/link";
import { connection } from "next/server";
import { getDashboardRecords } from "@/lib/dashboard-data";
import { getPublicPartnerLeaderboard } from "@/lib/partner-leaderboard";
import RankingBoard from "@/components/dashboard/ranking-board";
import Icon from "@/components/dashboard/icons";
import VictoryBar from "@/components/dashboard/victory-bar";
import LeaderboardRefresh from "@/components/dashboard/leaderboard-refresh";
import { Brand } from "@/components/landing/brand";
import { formatCompactNumber } from "@/lib/number-format";

export const metadata = {
<<<<<<< HEAD
  title: "Partner Collection Leaderboard | Donation Manager",
  description:
    "See partner rankings based on verified donation collections across Donation Manager locations.",
=======
  title: "Partner Collection Leaderboard | Saylani Donation Manager",
  description:
    "See partner rankings based on verified donation collections across Saylani Donation Manager locations.",
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
};

export default async function PublicLeaderboardPage() {
  await connection();
  const records = await getDashboardRecords([
    "cities",
    "partners",
    "collections",
    "donationBoxes",
<<<<<<< HEAD
    "publicLeaderboardDemo",
=======
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  ] as const);
  const rankings = getPublicPartnerLeaderboard(records);
  const boxCount = rankings.reduce((sum, partner) => sum + partner.installedBoxes, 0);
  const total = rankings.reduce((sum, partner) => sum + partner.verifiedFunds, 0);

  const metrics = [
    { label: "Active partners", value: formatCompactNumber(rankings.length), icon: "handshake" as const },
    { label: "Partner donation boxes", value: formatCompactNumber(boxCount), icon: "box" as const },
    { label: "Verified collections · PKR", value: formatCompactNumber(total), icon: "wallet" as const },
  ];

  return (
    <div className="min-h-screen bg-[#f5f8f1] text-[#203526]">
      <header className="border-b border-[#e2eadb] bg-white">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex h-[76px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-8"
        >
<<<<<<< HEAD
          <Link href="/" aria-label="Donation Manager home" className="flex min-w-0 items-center gap-3">
=======
          <Link href="/" aria-label="Saylani Donation Manager home" className="flex min-w-0 items-center gap-3">
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
            <Brand className="w-[138px] sm:w-[168px]" />
            <span className="hidden h-8 border-l border-[#e3ebe0] pl-3 text-xs font-semibold leading-4 text-[#657568] sm:block">
              Donation Manager
              <span className="block text-[10px] font-normal text-[#819176]">Partner impact</span>
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#dce8dc] px-3.5 py-2.5 text-xs font-bold text-[#276431] transition hover:bg-[#f3f8ef] sm:text-sm"
          >
            <Icon name="arrow" size={15} />
            Home
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-10">
        <section className="relative mb-6 overflow-hidden rounded-3xl bg-[#1f4d2a] px-5 py-7 text-white shadow-[0_18px_45px_rgba(32,53,38,.12)] sm:px-9 sm:py-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-28 size-80 rounded-full border-[38px] border-white/[.06]"
          />
          <div className="relative max-w-3xl">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c7dfa9] sm:text-xs">
<<<<<<< HEAD
              Donation Manager · Community partners
=======
              Saylani Donation Manager · Community partners
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Partner Collection Leaderboard
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#e0ebdb] sm:text-base">
              Recognizing partners by verified donations collected through their linked Saylani donation boxes.
            </p>
          </div>
        </section>

        <dl className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {metrics.map((item) => (
            <div
              key={item.label}
              className="flex min-w-0 items-center gap-4 rounded-2xl border border-[#e0e9db] bg-white p-4 shadow-[0_5px_18px_rgba(32,53,38,.035)] sm:p-5"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#edf5e7] text-[#276431]">
                <Icon name={item.icon} size={22} />
              </span>
              <div className="min-w-0">
                <dt className="text-xs text-[#718073]">{item.label}</dt>
                <dd className="mt-1 break-words text-xl font-bold tabular-nums text-[#276431] sm:text-2xl">
                  {item.value}
                </dd>
              </div>
            </div>
          ))}
        </dl>

        <VictoryBar
          leaders={rankings.map((partner) => ({ name: partner.partnerName, value: partner.verifiedFunds }))}
          href="#partner-rankings"
          emptyName="Awaiting partner"
          title="Partner podium"
          subtitle="Verified collection leaders"
        />

        <section aria-label="Partner rankings" className="overflow-hidden rounded-3xl border border-[#e0e9db] bg-white shadow-[0_8px_28px_rgba(32,53,38,.045)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf1e9] px-4 py-4 sm:px-7">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#72915f]">Verified performance</p>
              <h2 className="mt-1 text-lg font-bold text-[#203526]">Partner rankings</h2>
              <p className="mt-1 text-xs text-[#718073]">Linked boxes across all partner locations are combined.</p>
            </div>
            <LeaderboardRefresh />
          </div>
          <div id="partner-rankings" className="scroll-mt-5 p-3 sm:p-5">
            <RankingBoard
              emptyName="Awaiting partner"
              entries={rankings.map((partner) => ({
                name: partner.partnerName,
                value: partner.verifiedFunds,
                detail: `${formatCompactNumber(partner.installedBoxes)} donation boxes`,
              }))}
              label="Partner collection champions"
            />
          </div>
        </section>

        <p className="mt-5 text-center text-xs text-[#819176]">
          Rankings use verified collection records. Unverified collections are not included.
        </p>
      </main>
    </div>
  );
}
