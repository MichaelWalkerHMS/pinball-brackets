/**
 * A season is named for the year its championships are played in: the
 * January 2027 state championships are the 2027 season.
 *
 * The season comes from a tournament's start date, not its `year` column. Last
 * season's imports were all saved with year 2025 even though they were played in
 * January 2026, so `year` can't separate one season from the next.
 */

// Championships are played early in the year, so everything switches over to the
// next season on July 1. That puts late December in the upcoming January's season.
const ROLLOVER_MONTH = 6; // July (months are 0-based)

export function getSeason(date: Date | string): number {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  return d.getUTCMonth() >= ROLLOVER_MONTH ? year + 1 : year;
}

export function getCurrentSeason(): number {
  return getSeason(new Date());
}

/** The page that lists a tournament for a logged-in user: last season has its own */
export function getSeasonHomePath(startDate: string): "/" | "/last-year" {
  return getSeason(startDate) === getCurrentSeason() - 1 ? "/last-year" : "/";
}
