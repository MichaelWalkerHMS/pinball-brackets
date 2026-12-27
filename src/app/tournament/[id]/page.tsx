import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLeaderboard } from "./actions";
import Leaderboard from "@/components/leaderboard/Leaderboard";
import ResponsiveHeader from "@/components/ResponsiveHeader";
import { getCurrentSeason, getSeason, getSeasonHomePath } from "@/lib/season";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function TournamentHubPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Fetch tournament
  const { data: tournament, error: tournamentError } = await supabase
    .from("tournaments")
    .select("*")
    .eq("id", id)
    .single();

  if (tournamentError || !tournament) {
    notFound();
  }

  const season = getSeason(tournament.start_date);
  const isPastSeason = season < getCurrentSeason();

  // Check if predictions are locked (locked when results exist or the season is over)
  const { count: resultCount } = await supabase
    .from("results")
    .select("*", { count: "exact", head: true })
    .eq("tournament_id", id);

  const isLocked = isPastSeason || (resultCount ?? 0) > 0;

  // The home page only offers this season's tournaments, so don't send people
  // there to create a bracket for one from another season
  const canCreate = !isLocked && season === getCurrentSeason();

  // Fetch leaderboard data
  const { entries, userBracketIds } = await getLeaderboard(id);

  return (
    <main className="min-h-screen p-4 md:p-8">
      {/* Header */}
      <div className="flex justify-between items-start gap-4 mb-6">
        <div className="min-w-0 flex-1">
          <Link
            href={user ? getSeasonHomePath(tournament.start_date) : "/"}
            className="text-[rgb(var(--color-accent-primary))] hover:underline text-sm mb-2 inline-block"
          >
            <span className="hidden sm:inline">&larr; Back to Tournaments</span>
            <span className="sm:hidden">&larr; Back</span>
          </Link>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold">{tournament.name}</h1>
          <p className="text-sm text-[rgb(var(--color-text-secondary))]">
            {tournament.player_count} players &bull;{" "}
            <span
              className={
                isLocked ? "text-[rgb(var(--color-error-icon))] font-medium" : "text-[rgb(var(--color-success-icon))]"
              }
              title={isLocked && !isPastSeason ? "Now that results are coming in, no changes are allowed to brackets. Good luck!" : undefined}
            >
              {isPastSeason ? "Season Over" : isLocked ? "Locked - Results Coming In" : "Predictions Open"}
            </span>
          </p>
        </div>
        <div className="flex-shrink-0">
          <ResponsiveHeader />
        </div>
      </div>

      {/* Content with max-width */}
      <div className="max-w-4xl mx-auto">
        {/* User CTA Section */}
        <div className="mb-6">
          {user ? (
            <div className="p-4 bg-[rgb(var(--color-bg-secondary))] border border-[rgb(var(--color-border-primary))] rounded-lg">
              {userBracketIds.length > 0 ? (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-sm sm:text-base text-[rgb(var(--color-text-primary))]">
                    You have {userBracketIds.length} bracket{userBracketIds.length > 1 ? "s" : ""} for this tournament.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    {canCreate && (
                      <Link
                        href="/"
                        className="px-4 py-2 border border-[rgb(var(--color-accent-primary))] text-[rgb(var(--color-accent-primary))] rounded-lg hover:bg-[rgb(var(--color-accent-light))] font-medium text-center"
                      >
                        Create Another
                      </Link>
                    )}
                    <Link
                      href={getSeasonHomePath(tournament.start_date)}
                      className="px-4 py-2 bg-[rgb(var(--color-accent-primary))] text-white rounded-lg hover:bg-[rgb(var(--color-accent-hover))] font-medium text-center"
                    >
                      {isPastSeason ? "Go to My Brackets" : "Go to Dashboard"}
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-sm sm:text-base text-[rgb(var(--color-text-primary))]">
                    {isLocked
                      ? "Predictions are locked for this tournament."
                      : "You haven't created a bracket yet."}
                  </p>
                  {canCreate && (
                    <Link
                      href="/"
                      className="px-4 py-2 bg-[rgb(var(--color-accent-primary))] text-white rounded-lg hover:bg-[rgb(var(--color-accent-hover))] font-medium text-center"
                    >
                      Create Your Bracket
                    </Link>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 bg-[rgb(var(--color-accent-light))] border border-[rgb(var(--color-accent-primary))] rounded-lg">
              <p className="text-[rgb(var(--color-accent-text))]">
                <Link href="/login" className="font-medium hover:underline">
                  Log in
                </Link>{" "}
                or{" "}
                <Link href="/signup" className="font-medium hover:underline">
                  sign up
                </Link>{" "}
                {isPastSeason
                  ? "to make brackets for this year's championships!"
                  : "to create your bracket prediction!"}
              </p>
            </div>
          )}
        </div>

        {/* Leaderboard */}
        <Leaderboard entries={entries} currentUserId={user?.id || null} />
      </div>
    </main>
  );
}
