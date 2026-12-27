/** Places that hold an IFPA state or provincial championship, in dropdown order */
export const STATES = [
  // United States
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
  "Connecticut", "Delaware", "District of Columbia", "Florida", "Georgia",
  "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky",
  "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
  "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
  "New Hampshire", "New Jersey", "New Mexico", "New York",
  "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
  "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota",
  "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington",
  "West Virginia", "Wisconsin", "Wyoming",
  // Canada
  "Alberta", "British Columbia", "Manitoba", "New Brunswick",
  "Newfoundland and Labrador", "Northwest Territories", "Nova Scotia",
  "Nunavut", "Ontario", "Prince Edward Island", "Quebec", "Saskatchewan",
  "Yukon",
];

// Longest first, so "West Virginia" is found before "Virginia"
const LONGEST_FIRST = [...STATES].sort((a, b) => b.length - a.length);

/**
 * Find the state or province named in some text, such as a tournament name.
 * Returns null when there is none, or more than one, so a person can choose.
 */
export function findState(text: string): string | null {
  let remaining = text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "") // Québec -> Quebec
    .replace(/-/g, " ")
    .replace(/\bKansas City\b/gi, " ") // Mostly in Missouri
    .replace(/\bWashington[\s,(-]*D\.?\s?C\b\.?/gi, "District of Columbia");
  const found: string[] = [];

  for (const state of LONGEST_FIRST) {
    const pattern = new RegExp(`\\b${state}\\b`, "gi");
    if (pattern.test(remaining)) {
      found.push(state);
      remaining = remaining.replace(pattern, " ");
    }
  }

  return found.length === 1 ? found[0] : null;
}
