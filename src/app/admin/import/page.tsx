"use client";

import { useState } from "react";
import Link from "next/link";
import { importTournament, previewTournamentImport } from "@/app/admin/actions";
import { parseImportLinks, type ImportOutcome, type ImportPreview } from "@/lib/matchplay";
import { STATES } from "@/lib/states";

interface ImportRow {
  matchplayId: string;
  state: string;
  included: boolean;
  preview: ImportPreview;
  outcome?: ImportOutcome;
}

const FETCH_DELAY_MS = 1500; // Delay between Match Play calls to avoid rate limiting
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Turn a refusal or a lost connection into a problem that shows on the row */
async function askServer<T extends { status: string }>(request: Promise<T | { error: string }>) {
  try {
    const result = await request;
    return "error" in result ? { status: "problem" as const, message: result.error } : result;
  } catch {
    return { status: "problem" as const, message: "Couldn't reach the server. Try again." };
  }
}

/** A row that can still be imported, including one whose last attempt failed */
function canImport(row: ImportRow): boolean {
  return row.preview.status === "ready" && (!row.outcome || row.outcome.status === "problem");
}

export default function ImportTournamentsPage() {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [unreadable, setUnreadable] = useState<string[]>([]);
  const [progress, setProgress] = useState<string | null>(null);

  const isBusy = progress !== null;
  const selected = rows.filter((row) => row.included && canImport(row));
  const missingState = selected.filter((row) => !row.state).length;
  const createdCount = rows.filter((row) => row.outcome?.status === "created").length;

  function updateRow(matchplayId: string, changes: Partial<ImportRow>) {
    setRows((prev) =>
      prev.map((row) => (row.matchplayId === matchplayId ? { ...row, ...changes } : row))
    );
  }

  async function handlePreview() {
    const parsed = parseImportLinks(text);
    setUnreadable(parsed.unreadable);
    setRows([]);

    for (const [i, link] of parsed.links.entries()) {
      setProgress(`Checking ${i + 1} of ${parsed.links.length}...`);
      const preview = await askServer(previewTournamentImport(link.matchplayId));
      const nameState = preview.status === "ready" ? preview.draft.state : null;
      if (preview.status === "ready" && link.state && nameState && link.state !== nameState) {
        preview.draft.warnings.push(
          `You pasted ${link.state}, but the name says ${nameState}. Check the state.`
        );
      }
      setRows((prev) => [
        ...prev,
        {
          matchplayId: link.matchplayId,
          state: link.state ?? nameState ?? "",
          // Anything with a warning has to be chosen on purpose
          included: preview.status === "ready" && preview.draft.warnings.length === 0,
          preview,
        },
      ]);
      // Tournaments we already have don't use a Match Play call
      if (i < parsed.links.length - 1 && preview.status !== "exists") {
        await sleep(FETCH_DELAY_MS);
      }
    }
    setProgress(null);
  }

  async function handleImport() {
    for (const [i, row] of selected.entries()) {
      setProgress(`Importing ${i + 1} of ${selected.length}...`);
      const outcome = await askServer(importTournament(row.matchplayId, row.state));
      updateRow(row.matchplayId, { outcome });
      if (i < selected.length - 1) await sleep(FETCH_DELAY_MS);
    }
    setProgress(null);
  }

  return (
    <div>
      {/* Breadcrumb */}
      <div className="mb-6">
        <Link
          href="/admin"
          className="text-[rgb(var(--color-accent-primary))] hover:underline text-sm"
        >
          &larr; Back to Tournaments
        </Link>
      </div>

      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[rgb(var(--color-text-primary))]">
          Import Tournaments
        </h1>
        <p className="text-[rgb(var(--color-text-secondary))] mt-1">
          Paste Match Play links, check the preview, then import. Nothing is saved until you
          import.
        </p>
      </div>

      {/* Links */}
      <div className="bg-[rgb(var(--color-bg-primary))] rounded-lg border border-[rgb(var(--color-border-primary))] p-6 mb-6">
        <label
          htmlFor="links"
          className="block text-sm font-medium text-[rgb(var(--color-text-secondary))] mb-1"
        >
          Match Play links
        </label>
        <textarea
          id="links"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={isBusy}
          rows={8}
          placeholder={
            "Michigan https://app.matchplay.events/tournaments/12345\nhttps://app.matchplay.events/tournaments/67890"
          }
          className="w-full px-3 py-2 font-mono text-sm border border-[rgb(var(--color-border-secondary))] rounded-lg focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent-primary))] bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-text-primary))]"
        />
        <p className="text-xs text-[rgb(var(--color-text-muted))] mt-1 mb-4">
          One tournament per line. You can paste spreadsheet rows, and a state on the same line is
          used.
          Tournaments with a warning start unchecked.
        </p>
        <button
          type="button"
          onClick={handlePreview}
          disabled={isBusy || !text.trim()}
          className="px-4 py-2 bg-[rgb(var(--color-accent-primary))] text-white rounded-lg hover:bg-[rgb(var(--color-accent-hover))] font-medium disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Preview
        </button>
      </div>

      {unreadable.length > 0 && (
        <div className="mb-6 p-4 bg-[rgb(var(--color-warning-bg-light))] border border-[rgb(var(--color-warning-border))] rounded-lg text-sm text-[rgb(var(--color-warning-text))]">
          <p className="font-medium">No Match Play tournament link found on these lines:</p>
          <ul className="list-disc pl-5 mt-1 break-words">
            {unreadable.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Preview */}
      {rows.length > 0 && (
        <ul
          aria-label="Tournaments to import"
          className="bg-[rgb(var(--color-bg-primary))] rounded-lg border border-[rgb(var(--color-border-primary))] divide-y divide-[rgb(var(--color-border-primary))] mb-6"
        >
          {rows.map((row) => (
            <ImportRowItem
              key={row.matchplayId}
              row={row}
              disabled={isBusy}
              onChange={(changes) => updateRow(row.matchplayId, changes)}
            />
          ))}
        </ul>
      )}

      {/* Progress and confirm */}
      <div className="flex flex-wrap items-center gap-4">
        {selected.length > 0 && (
          <button
            type="button"
            onClick={handleImport}
            disabled={isBusy || missingState > 0}
            className="px-4 py-2 bg-[rgb(var(--color-accent-primary))] text-white rounded-lg hover:bg-[rgb(var(--color-accent-hover))] font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Import {selected.length} {selected.length === 1 ? "tournament" : "tournaments"}
          </button>
        )}
        <p role="status" className="text-sm text-[rgb(var(--color-text-secondary))]">
          {progress ??
            (missingState > 0
              ? `Choose a state for ${missingState} more, or uncheck them.`
              : createdCount > 0
                ? `${createdCount} imported.`
                : selected.length === 0 && rows.some(canImport)
                  ? "Check the tournaments you want to import."
                  : "")}
        </p>
      </div>
    </div>
  );
}

function ImportRowItem({
  row,
  disabled,
  onChange,
}: {
  row: ImportRow;
  disabled: boolean;
  onChange: (changes: Partial<ImportRow>) => void;
}) {
  const { matchplayId, preview, outcome } = row;
  const draft = preview.status === "ready" ? preview.draft : null;
  // Once an import was tried, its outcome replaces the preview
  const current = outcome ?? preview;
  const editable = canImport(row);
  const warnings =
    current.status === "created" ? current.warnings : editable && draft ? draft.warnings : [];
  const name =
    draft?.name ??
    (current.status === "exists" ? current.tournament.name : `Match Play ${matchplayId}`);

  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-3 p-4">
      <div className="flex items-start gap-3 flex-1 min-w-0">
        {editable && (
          <input
            type="checkbox"
            checked={row.included}
            onChange={(e) => onChange({ included: e.target.checked })}
            disabled={disabled}
            aria-label={`Include ${name}`}
            className="w-4 h-4 mt-1 flex-shrink-0"
          />
        )}
        <div className="min-w-0">
          <a
            href={`https://app.matchplay.events/tournaments/${matchplayId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[rgb(var(--color-text-primary))] hover:underline break-words"
          >
            {name}
          </a>
          {draft && (
            <p className="text-sm text-[rgb(var(--color-text-secondary))]">
              {draft.season} season &bull;{" "}
              {new Date(draft.startDate).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}{" "}
              &bull; {draft.playerCount} players &bull;{" "}
              {draft.tournamentType === "womens" ? "Women's" : "Open"}
            </p>
          )}
          {warnings.map((warning) => (
            <p key={warning} className="text-sm text-[rgb(var(--color-warning-text))]">
              {warning}
            </p>
          ))}
          {current.status === "problem" && (
            <p className="text-sm text-[rgb(var(--color-error-text))]">{current.message}</p>
          )}
          {current.status === "exists" && current.missingPlayers && (
            <p className="text-sm text-[rgb(var(--color-warning-text))]">
              It has no players yet. Sync players from the Tournaments page.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 flex-shrink-0">
        {editable && (
          <select
            value={row.state}
            onChange={(e) => onChange({ state: e.target.value })}
            disabled={disabled}
            aria-label={`State for ${name}`}
            className="px-3 py-2 text-sm border border-[rgb(var(--color-border-secondary))] rounded-lg bg-[rgb(var(--color-bg-primary))] text-[rgb(var(--color-text-primary))]"
          >
            <option value="">Select State/Province...</option>
            {STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        )}
        <StatusBadge current={current} />
      </div>
    </li>
  );
}

function StatusBadge({ current }: { current: ImportPreview | ImportOutcome }) {
  const badge = "px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap";

  switch (current.status) {
    case "created":
      return (
        <Link
          href={`/admin/tournament/${current.tournamentId}`}
          className={`${badge} bg-[rgb(var(--color-success-bg))] text-[rgb(var(--color-success-text))] hover:underline`}
        >
          Imported &rarr;
        </Link>
      );
    case "exists":
      return (
        <Link
          href={`/admin/tournament/${current.tournament.id}`}
          className={`${badge} bg-[rgb(var(--color-bg-tertiary))] text-[rgb(var(--color-text-secondary))] hover:underline`}
        >
          Already exists &rarr;
        </Link>
      );
    case "problem":
      return (
        <span className={`${badge} bg-[rgb(var(--color-error-bg))] text-[rgb(var(--color-error-text))]`}>
          Problem
        </span>
      );
    case "ready":
      return (
        <span className={`${badge} bg-[rgb(var(--color-accent-light))] text-[rgb(var(--color-accent-text))]`}>
          New
        </span>
      );
  }
}
