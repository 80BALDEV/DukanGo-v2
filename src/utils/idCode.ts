export type EntityRole = 'customer' | 'shop' | 'rider';

const ROLE_PREFIX: Record<EntityRole, string> = {
  customer: 'C',
  shop: 'S',
  rider: 'R',
};

export const ID_CODE_START_SEQ = 1000;

export const ID_CODE_PATTERN = /^DG-(C|S|R)-[0-9]{4,10}$/;

export function formatIdCode(role: EntityRole, sequence: number): string {
  const safeSeq = Math.max(ID_CODE_START_SEQ + 1, Math.floor(sequence));
  return `DG-${ROLE_PREFIX[role]}-${safeSeq}`;
}

export function isValidIdCode(code: unknown): code is string {
  return typeof code === 'string' && ID_CODE_PATTERN.test(code.trim());
}

export function parseIdCodeSequence(code?: string | null, role?: EntityRole): number {
  if (!code || typeof code !== 'string') return 0;
  const trimmed = code.trim().toUpperCase();
  const match = trimmed.match(/^DG-(C|S|R)-(\d{4,10})$/);
  if (!match) return 0;
  if (role && match[1] !== ROLE_PREFIX[role]) return 0;
  const num = Number(match[2]);
  return Number.isFinite(num) ? num : 0;
}

export function getDisplayIdCode(
  code: string | undefined | null,
  role: EntityRole
): string {
  if (code && isValidIdCode(code)) return code.trim().toUpperCase();
  return `DG-${ROLE_PREFIX[role]}-PENDING`;
}

export function maxSequenceFromDocs(
  docs: { idCode?: string | null }[],
  role: EntityRole,
  currentCounter = ID_CODE_START_SEQ
): number {
  let max = Math.max(ID_CODE_START_SEQ, Math.floor(currentCounter) || ID_CODE_START_SEQ);
  for (const d of docs) {
    const seq = parseIdCodeSequence(d.idCode, role);
    if (seq > max) max = seq;
  }
  return max;
}
