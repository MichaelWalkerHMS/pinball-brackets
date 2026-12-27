import { getCurrentSeason, getSeason } from "@/lib/season";
import { findState } from "@/lib/states";
import type { TournamentType } from "@/lib/types";
import { mapMatchPlayPlayers, type MappedPlayer } from "./playerMapper";
import type { MatchPlayTournamentWithPlayers } from "./types";

/** One Match Play link found in the pasted text */
export interface ImportLink {
  matchplayId: string;
  /** State written on the same line as the link, if any */
  state: string | null;
}

/** What an import would create, worked out from the Match Play tournament */
export interface TournamentDraft {
  name: string;
  /** Best guess from the tournament name. The admin confirms or corrects it. */
  state: string | null;
  season: number;
  startDate: string;
  endDate: string;
  playerCount: 16 | 24;
  tournamentType: TournamentType;
  players: MappedPlayer[];
  /** Things to check that don't stop the import */
  warnings: string[];
}

interface AlreadyExists {
  status: "exists";
  tournament: { id: string; name: string };
  /** True when an earlier import stopped before saving the players */
  missingPlayers: boolean;
}

interface ImportProblem {
  status: "problem";
  message: string;
}

export type ImportPreview =
  | { status: "ready"; draft: TournamentDraft }
  | AlreadyExists
  | ImportProblem;

export type ImportOutcome =
  | { status: "created"; tournamentId: string; warnings: string[] }
  | AlreadyExists
  | ImportProblem;

const TOURNAMENT_LENGTH_MS = 10 * 60 * 60 * 1000; // 10 hours

/**
 * Read Match Play links out of pasted text: a list of links, or spreadsheet rows
 * that also name the state. Repeated links are returned once. Lines without a
 * usable link are returned separately so they can be shown rather than dropped.
 */
export function parseImportLinks(text: string): {
  links: ImportLink[];
  unreadable: string[];
} {
  const links = new Map<string, ImportLink>();
  const unreadable: string[] = [];

  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;

    const matches = [...line.matchAll(/matchplay\.events\/tournaments\/(\d+)/gi)];
    if (matches.length === 0) {
      unreadable.push(line.trim());
      continue;
    }

    // Leave out every link, since a stream address can contain a state name too
    const state = findState(line.replace(/[^\s,;]*\/[^\s,;]*/g, " "));
    for (const [, matchplayId] of matches) {
      if (!links.has(matchplayId)) links.set(matchplayId, { matchplayId, state });
    }
  }

  return { links: [...links.values()], unreadable };
}

/**
 * Work out what to create from a Match Play tournament, or why it can't be imported.
 */
export function buildTournamentDraft(
  tournament: MatchPlayTournamentWithPlayers
): { status: "ready"; draft: TournamentDraft } | ImportProblem {
  // Match Play uses a 32 bracket for 24 players, because the top 8 seeds get byes
  const playerCount =
    tournament.bracketSize === 32 ? 24 : tournament.bracketSize === 16 ? 16 : null;
  if (!playerCount) {
    return {
      status: "problem",
      message: `${tournament.name}: bracket size ${tournament.bracketSize ?? "not set"} isn't supported. It must be 16, or 32 for 24 players.`,
    };
  }

  // The season comes from the start date, so don't guess one
  const start = new Date(tournament.startUtc ?? NaN);
  if (Number.isNaN(start.getTime())) {
    return {
      status: "problem",
      message: `${tournament.name}: no start date on Match Play yet.`,
    };
  }

  const players = mapMatchPlayPlayers(tournament.players ?? []);
  if (players.length === 0) {
    return {
      status: "problem",
      message: `${tournament.name}: no seeded players on Match Play yet. Import it again once seeds are set.`,
    };
  }
  if (players.length > playerCount) {
    return {
      status: "problem",
      message: `${tournament.name}: ${players.length} active players is too many for a ${playerCount}-player bracket.`,
    };
  }

  const season = getSeason(start);
  const warnings: string[] = [];
  if (season !== getCurrentSeason()) {
    warnings.push(`This is a ${season} season tournament, not ${getCurrentSeason()}.`);
  }
  if (players.length < playerCount) {
    warnings.push(`Only ${players.length} of ${playerCount} players are seeded so far.`);
  }
  if (tournament.status === "started" || tournament.status === "completed") {
    warnings.push(
      "Already started on Match Play. Sync results right after importing: predictions stay open until then."
    );
  }

  return {
    status: "ready",
    draft: {
      name: tournament.name,
      state: findState(tournament.name),
      season,
      startDate: start.toISOString(),
      endDate: new Date(start.getTime() + TOURNAMENT_LENGTH_MS).toISOString(),
      playerCount,
      tournamentType: /\bwom[ea]n|\bwnacs\b/i.test(tournament.name) ? "womens" : "open",
      players,
      warnings,
    },
  };
}
