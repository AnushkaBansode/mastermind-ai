/**
 * Session-scoped index of public grievance reference IDs belonging to the
 * current anonymous citizen session.
 *
 * IMPORTANT: The backend does not yet provide a GET /api/citizen/grievances
 * list endpoint (GET /api/grievances is staff-only and returns 403 for CITIZEN).
 * We only store reference strings per session_id in sessionStorage and ALWAYS
 * hydrate full grievance details live from GET /api/grievances/{reference}.
 * Never stores fake grievance records or statuses.
 */

const PREFIX = 'mastermind_citizen_refs_';

function storageKey(sessionId: string): string {
  return `${PREFIX}${sessionId}`;
}

export function getCitizenTrackedReferences(sessionId: string | null | undefined): string[] {
  if (!sessionId || typeof window === 'undefined' || !window.sessionStorage) return [];
  try {
    const raw = window.sessionStorage.getItem(storageKey(sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item).trim())
      .filter((item) => item.length > 0);
  } catch {
    return [];
  }
}

export function addCitizenTrackedReference(
  sessionId: string | null | undefined,
  reference: string | null | undefined
): void {
  if (!sessionId || !reference || typeof window === 'undefined' || !window.sessionStorage) return;
  const clean = reference.trim();
  if (!clean) return;
  try {
    const existing = getCitizenTrackedReferences(sessionId);
    const deduped = [clean, ...existing.filter((r) => r.toUpperCase() !== clean.toUpperCase())];
    window.sessionStorage.setItem(storageKey(sessionId), JSON.stringify(deduped.slice(0, 50)));
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}
