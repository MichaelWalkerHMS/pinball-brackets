/**
 * Match Play Events API Integration
 *
 * Provides a client for interacting with the Match Play Events API
 * to fetch tournament data, players, and game results.
 */

export {
  MatchPlayClient,
  createMatchPlayClient,
  safeMatchPlayCall,
} from './client';
export type { SafeMatchPlayResult } from './client';
export { MatchPlayError } from './types';
export type {
  MatchPlayTournament,
  MatchPlayTournamentWithPlayers,
  MatchPlayPlayer,
  MatchPlayGame,
  MatchPlayApiResponse,
  MatchPlayApiListResponse,
  MatchPlayApiError,
} from './types';

export {
  mapMatchPlayPlayers,
  comparePlayerLists,
  hasDiffChanges,
} from './playerMapper';
export type { MappedPlayer, PlayerDiff, TournamentPreview } from './playerMapper';

export { parseImportLinks, buildTournamentDraft } from './tournamentImport';
export type {
  ImportLink,
  ImportOutcome,
  ImportPreview,
  TournamentDraft,
} from './tournamentImport';

export {
  mapMatchPlayGames,
  countResultsByRound,
  buildSeedMap,
  getRoundFromIndex,
  getPositionFromIndex,
  getOpeningRoundPosition,
} from './resultMapper';
export type { MappedResult, MapResultsOutput } from './resultMapper';
