/**
 * This season's Michigan tournament for the dev database. Used by the seed script,
 * and by the E2E setup when dev doesn't have one yet.
 */

import { getCurrentSeason } from '../lib/season';

// Dated in the current season, because the home page (and the E2E tests that
// pick a tournament there) only shows this season's tournaments
const SEASON = getCurrentSeason();
export const TOURNAMENT_DATA = {
  name: `${SEASON} Michigan State Championship`,
  state: 'Michigan',
  year: SEASON,
  start_date: `${SEASON}-01-17T13:00:00-05:00`,
  end_date: `${SEASON}-01-18T20:00:00-05:00`,
  player_count: 24,
  status: 'upcoming' as const,
  is_active: true,
  timezone: 'America/New_York',
  scoring_config: {
    opening: 1,
    round_of_16: 2,
    quarters: 3,
    semis: 4,
    finals: 5,
  },
};

// 2025 NACS Michigan qualifying (Attending/Unknown only, excludes "Not Attending")
// Source: https://www.ifpapinball.com/series/nacs/2025/qualifying.php?year=2025&s=MI
export const PLAYER_NAMES = [
  'Dominic Labella',
  'Matthew Stacks',
  'Rodney Minch',
  'Tyrus Eagle',
  'Daniel Overbeek',
  'Michael Walker',
  'Andy Rosa',
  'Justin Stone',
  'Ethan Magnum',
  'Jared August',
  'Aaron Niemi',
  'Jason Humphrey',
  'Meredith Walton',
  'Chris Tabaka',
  'Phil Harmon',
  'Alex Harmon',
  'Philip Salminen',
  'Stacey Siegel',
  'Jim Droski',
  'Tom Deemter',
  'Evan Williams',
  'Nick Campbell',
  'Alex Darling',
  'Arthur Ruple',
];
