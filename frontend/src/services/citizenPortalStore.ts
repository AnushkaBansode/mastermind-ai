/**
 * Isolated client-side state helpers for the Citizen Portal:
 * - Read/unread notification IDs per citizen session (does NOT alter backend rows)
 * - Client-side evidence file validation & preview metadata
 */

const READ_NOTIFS_PREFIX = 'mastermind_cit_read_notifs_';

export function getReadNotificationIds(sessionId: string | null | undefined): Set<string> {
  if (!sessionId || typeof window === 'undefined' || !window.localStorage) {
    return new Set();
  }
  try {
    const raw = window.localStorage.getItem(`${READ_NOTIFS_PREFIX}${sessionId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markNotificationRead(
  sessionId: string | null | undefined,
  notificationId: string
): void {
  if (!sessionId || !notificationId || typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    const next = getReadNotificationIds(sessionId);
    next.add(notificationId);
    window.localStorage.setItem(
      `${READ_NOTIFS_PREFIX}${sessionId}`,
      JSON.stringify(Array.from(next))
    );
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function markAllNotificationsRead(
  sessionId: string | null | undefined,
  ids: string[]
): void {
  if (!sessionId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const next = getReadNotificationIds(sessionId);
    for (const id of ids) next.add(id);
    window.localStorage.setItem(
      `${READ_NOTIFS_PREFIX}${sessionId}`,
      JSON.stringify(Array.from(next))
    );
  } catch {
    // Ignore storage errors
  }
}

export interface EvidenceAttachment {
  id: string;
  file: File;
  kind: 'image' | 'video' | 'document';
  previewUrl: string | null;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per file

export function validateEvidenceFile(file: File): {
  valid: boolean;
  kind?: EvidenceAttachment['kind'];
  error?: string;
} {
  if (file.size > MAX_FILE_BYTES) {
    return { valid: false, error: 'File exceeds the 10 MB size limit.' };
  }
  if (file.type.startsWith('image/')) {
    return { valid: true, kind: 'image' };
  }
  if (file.type.startsWith('video/')) {
    return { valid: true, kind: 'video' };
  }
  if (
    file.type === 'application/pdf' ||
    file.type.startsWith('text/') ||
    file.name.toLowerCase().endsWith('.pdf') ||
    file.name.toLowerCase().endsWith('.doc') ||
    file.name.toLowerCase().endsWith('.docx')
  ) {
    return { valid: true, kind: 'document' };
  }
  return {
    valid: false,
    error: 'Unsupported file type. Upload an image, video, PDF, or document.',
  };
}
