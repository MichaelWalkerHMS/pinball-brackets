import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import ResponsiveHeader from "@/components/ResponsiveHeader";
import { MyBracketsTable } from "@/components/dashboard";
import { loadUserBrackets } from "@/app/tournament/[id]/actions";
import { logger, LogContext } from "@/lib/logger";
import { getCurrentSeason, getSeason } from "@/lib/season";
import type { Tournament } from "@/lib/types";

export const metadata: Metadata = {
  title: "Last Year's Brackets | Pinball Brackets",
};

export default async function LastYearPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const season = getCurrentSeason() - 1;

  const { data, error } = await supabase
    .from("tournaments")
    .select("id, name, state, start_date")
    .order("state")
    .order("name");

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to load last season's tournaments", { season, error });
  }

  const tournaments = (
    (data ?? []) as Pick<Tournament, "id" | "name" | "state" | "start_date">[]
  ).filter((t) => getSeason(t.start_date) === season);

  const userBrackets = await loadUserBrackets(season);

  return (
    <main className="min-h-screen p-4 md:p-8">
      {/* Header */}
      <div className="flex justify-between items-start gap-4 mb-6">
        <Link href="/" className="text-[rgb(var(--color-accent-primary))] hover:underline">
          <span className="hidden sm:inline">&larr; Back to Home</span>
          <span className="sm:hidden">&larr; Back</span>
        </Link>
        <div className="flex-shrink-0">
          <ResponsiveHeader />
        </div>
      </div>

      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-6">{season} Championships</h1>

        {userBrackets.length > 0 && (
          <div className="mb-8 p-6 border border-[rgb(var(--color-border-primary))] rounded-lg bg-[rgb(var(--color-bg-primary))]">
            <h2 className="text-xl font-semibold mb-4">My Brackets</h2>
            <MyBracketsTable brackets={userBrackets} />
          </div>
        )}

        <div className="p-6 border border-[rgb(var(--color-border-primary))] rounded-lg bg-[rgb(var(--color-bg-primary))]">
          <h2 className="text-xl font-semibold mb-4">Leaderboards</h2>
          {error ? (
            <p className="text-[rgb(var(--color-error-icon))]">
              Couldn&apos;t load last year&apos;s tournaments. Please try again.
            </p>
          ) : tournaments.length > 0 ? (
            <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {tournaments.map((t) => (
                <li key={t.id}>
                  <span className="block text-xs text-[rgb(var(--color-text-muted))]">{t.state}</span>
                  <Link
                    href={`/tournament/${t.id}`}
                    className="text-sm text-[rgb(var(--color-accent-primary))] hover:underline"
                  >
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[rgb(var(--color-text-secondary))]">
              There are no tournaments from last year.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
