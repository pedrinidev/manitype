/**
 * Invitados en competición: participan con un apodo, sin cuenta. El apodo se
 * normaliza igual en el navegador y en el servidor.
 */

export const GUEST_NAME_MIN = 3;
export const GUEST_NAME_MAX = 20;

/** Letras y números de cualquier alfabeto; espacios, puntos, guiones y _ solo en medio. */
const GUEST_NAME_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N} _.-]*[\p{L}\p{N}])?$/u;

/** Devuelve el apodo normalizado o null si no es válido. */
export function normalizeGuestName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < GUEST_NAME_MIN || name.length > GUEST_NAME_MAX) return null;
  return GUEST_NAME_PATTERN.test(name) ? name : null;
}
