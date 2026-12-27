/**
 * Simple structured logger for consistent log formatting.
 *
 * Provides prefixed log messages for easier filtering in production.
 * Each log includes a context tag (e.g., "[Tournament Results]") and
 * optional structured data. Pass the whole error object as `error`, not just
 * its message, so database error codes and stack traces reach the logs.
 */

export type LogData = Record<string, unknown>;

function formatMessage(context: string, message: string, data?: LogData): [string, LogData | string] {
  const formatted = `[${context}] ${message}`;
  return [formatted, data ?? ""];
}

export const logger = {
  error: (context: string, message: string, data?: LogData) => {
    const [formatted, logData] = formatMessage(context, message, data);
    console.error(formatted, logData);
  },

  warn: (context: string, message: string, data?: LogData) => {
    const [formatted, logData] = formatMessage(context, message, data);
    console.warn(formatted, logData);
  },
};

// Context tags, one per area of the app
export const LogContext = {
  TOURNAMENT: "Tournament",
  TOURNAMENT_RESULTS: "Tournament Results",
  TOURNAMENT_PLAYERS: "Tournament Players",
  MATCH_PLAY: "Match Play",
  IFPA: "IFPA",
  AUTH: "Auth",
  CMS: "CMS",
  SCORING: "Scoring",
  FEEDBACK: "Feedback",
} as const;
