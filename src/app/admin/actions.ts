"use server";

import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { TournamentFormData, TournamentStatus, TournamentType } from "@/lib/types";
import { logger, LogContext } from "@/lib/logger";
import {
  buildTournamentDraft,
  createMatchPlayClient,
  safeMatchPlayCall,
  type ImportOutcome,
  type ImportPreview,
} from "@/lib/matchplay";
import { STATES } from "@/lib/states";

/**
 * Get scoring configuration based on player count.
 * 24-player: Opening(1) + R16(2) + Quarters(3) + Semis(4) + Finals(5) = 53 max
 * 16-player: R16(1) + Quarters(2) + Semis(3) + Finals(4) = 29 max
 */
function getScoringConfig(playerCount: 16 | 24) {
  if (playerCount === 16) {
    return {
      opening: 0, // No opening round in 16-player
      round_of_16: 1,
      quarters: 2,
      semis: 3,
      finals: 4,
    };
  }
  // 24-player (default)
  return {
    opening: 1,
    round_of_16: 2,
    quarters: 3,
    semis: 4,
    finals: 5,
  };
}

/**
 * Verify the current user is an admin.
 * Returns the user if admin, or an error object if not.
 */
async function requireAdmin(): Promise<{ user: User } | { error: string }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated" };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single();

  if (!profile?.is_admin) {
    return { error: "Not authorized" };
  }

  return { user };
}

/**
 * Create a new tournament
 */
export async function createTournament(data: TournamentFormData) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  const supabase = await createClient();

  // Convert datetime-local values to ISO strings with timezone
  const tournamentData = {
    name: data.name,
    state: data.state,
    year: data.year,
    start_date: new Date(data.start_date).toISOString(),
    end_date: new Date(data.end_date).toISOString(),
    player_count: data.player_count,
    timezone: data.timezone,
    matchplay_id: data.matchplay_id || null,
    status: "upcoming" as const,
    is_active: true,
    scoring_config: getScoringConfig(data.player_count),
  };

  const { data: tournament, error } = await supabase
    .from("tournaments")
    .insert(tournamentData)
    .select()
    .single();

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to create tournament", { error });
    return { error: error.message };
  }

  revalidatePath("/admin");
  return { tournament };
}

/**
 * Update an existing tournament
 */
export async function updateTournament(
  id: string,
  data: Partial<TournamentFormData>
) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  const supabase = await createClient();

  // Build update object, converting dates if provided
  const updateData: Record<string, unknown> = {};

  if (data.name !== undefined) updateData.name = data.name;
  if (data.state !== undefined) updateData.state = data.state;
  if (data.year !== undefined) updateData.year = data.year;
  if (data.player_count !== undefined) {
    updateData.player_count = data.player_count;
    updateData.scoring_config = getScoringConfig(data.player_count);
  }
  if (data.timezone !== undefined) updateData.timezone = data.timezone;
  if (data.matchplay_id !== undefined)
    updateData.matchplay_id = data.matchplay_id || null;

  if (data.start_date !== undefined) {
    updateData.start_date = new Date(data.start_date).toISOString();
  }
  if (data.end_date !== undefined) {
    updateData.end_date = new Date(data.end_date).toISOString();
  }

  const { data: tournament, error } = await supabase
    .from("tournaments")
    .update(updateData)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to update tournament", { tournamentId: id, error });
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath(`/admin/tournament/${id}`);
  return { tournament };
}

/**
 * Delete a tournament and all associated data
 */
export async function deleteTournament(id: string) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  const supabase = await createClient();

  // Check how many brackets exist for this tournament
  const { count } = await supabase
    .from("brackets")
    .select("*", { count: "exact", head: true })
    .eq("tournament_id", id);

  if (count && count > 0) {
    return {
      error: `Cannot delete tournament with ${count} bracket(s). Remove all brackets first.`,
    };
  }

  const { error } = await supabase.from("tournaments").delete().eq("id", id);

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to delete tournament", { tournamentId: id, error });
    return { error: error.message };
  }

  revalidatePath("/admin");
  return { success: true };
}

/**
 * Update tournament status
 */
export async function updateTournamentStatus(
  id: string,
  status: TournamentStatus
) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("tournaments")
    .update({ status })
    .eq("id", id);

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to update tournament status", { tournamentId: id, error });
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath(`/admin/tournament/${id}`);
  return { success: true };
}

/**
 * Update tournament type (open/womens)
 */
export async function updateTournamentType(
  id: string,
  tournamentType: TournamentType
) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("tournaments")
    .update({ tournament_type: tournamentType })
    .eq("id", id);

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to update tournament type", { tournamentId: id, error });
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath(`/admin/tournament/${id}`);
  return { success: true };
}

/**
 * Toggle tournament visibility (is_active)
 */
export async function toggleTournamentVisibility(id: string) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  const supabase = await createClient();

  // Get current visibility
  const { data: tournament, error: fetchError } = await supabase
    .from("tournaments")
    .select("is_active")
    .eq("id", id)
    .single();

  if (fetchError) {
    return { error: fetchError.message };
  }

  // Toggle it
  const { error } = await supabase
    .from("tournaments")
    .update({ is_active: !tournament.is_active })
    .eq("id", id);

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to toggle tournament visibility", { tournamentId: id, error });
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath(`/admin/tournament/${id}`);
  return { success: true, is_active: !tournament.is_active };
}

/**
 * Check one Match Play tournament against our database and Match Play.
 * Callers must check for admin first.
 */
async function loadImport(matchplayId: string): Promise<ImportPreview> {
  // Server actions can be called with any input, and this ID goes into a URL
  if (typeof matchplayId !== "string" || !/^\d{1,12}$/.test(matchplayId)) {
    return { status: "problem", message: "Invalid Match Play tournament ID" };
  }

  const supabase = await createClient();
  const { data: existing, error } = await supabase
    .from("tournaments")
    .select("id, name, players(seed)")
    .eq("matchplay_id", matchplayId)
    .limit(1);

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to check for an existing tournament", { matchplayId, error });
    return { status: "problem", message: "Couldn't check whether this tournament already exists" };
  }
  if (existing.length > 0) {
    const { id, name, players } = existing[0];
    return { status: "exists", tournament: { id, name }, missingPlayers: players.length === 0 };
  }

  const result = await safeMatchPlayCall(
    () => createMatchPlayClient().getTournamentWithPlayers(matchplayId),
    "fetch tournament",
    { matchplayId }
  );
  if (!result.success) {
    return {
      status: "problem",
      message: result.status === 404 ? "Tournament not found on Match Play" : result.error,
    };
  }

  return buildTournamentDraft(result.data);
}

/**
 * Show what importing a Match Play tournament would create, without saving anything
 */
export async function previewTournamentImport(
  matchplayId: string
): Promise<ImportPreview | { error: string }> {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  return loadImport(matchplayId);
}

/**
 * Create a tournament and its players from Match Play.
 * Fetches everything again instead of trusting preview data sent by the browser.
 * Results aren't imported: the results sync does that and recalculates scores.
 */
export async function importTournament(
  matchplayId: string,
  state: string
): Promise<ImportOutcome | { error: string }> {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return { error: auth.error };
  }

  if (!STATES.includes(state)) {
    return { status: "problem", message: "Choose a state or province" };
  }

  const loaded = await loadImport(matchplayId);
  if (loaded.status !== "ready") {
    return loaded;
  }
  const { draft } = loaded;

  const supabase = await createClient();
  const { data: tournament, error } = await supabase
    .from("tournaments")
    .insert({
      name: draft.name,
      state,
      year: draft.season,
      start_date: draft.startDate,
      end_date: draft.endDate,
      player_count: draft.playerCount,
      tournament_type: draft.tournamentType,
      timezone: "America/New_York", // Only shown in the admin overview; editable there
      matchplay_id: matchplayId,
      status: "upcoming",
      is_active: true,
      scoring_config: getScoringConfig(draft.playerCount),
    })
    .select("id")
    .single();

  if (error) {
    logger.error(LogContext.TOURNAMENT, "Failed to import tournament", { matchplayId, error });
    return {
      status: "problem",
      message:
        error.code === "42501" // Postgres: blocked by row level security
          ? "The database's access rules don't let admins add tournaments"
          : "Failed to create the tournament",
    };
  }

  const { error: playersError } = await supabase.from("players").insert(
    draft.players.map((p) => ({
      tournament_id: tournament.id,
      name: p.name,
      seed: p.seed,
      matchplay_id: p.matchplay_id,
      ifpa_id: p.ifpa_id,
    }))
  );

  revalidatePath("/admin");

  if (playersError) {
    logger.error(LogContext.TOURNAMENT_PLAYERS, "Failed to import players", {
      tournamentId: tournament.id,
      matchplayId,
      error: playersError,
    });
    return {
      status: "created",
      tournamentId: tournament.id,
      warnings: [
        "Created, but its players couldn't be saved. Sync players from the Tournaments page.",
        ...draft.warnings,
      ],
    };
  }

  // Match Play may have changed since the preview, so these can be new
  return { status: "created", tournamentId: tournament.id, warnings: draft.warnings };
}
