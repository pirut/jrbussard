/* The standard field report, format 1, sent straight from the game by Bug
   Courier's "post:" tracker to POST /report. There is no web form. See
   docs/survey.md for the field list. Pure, no Convex. */

export const REPORT_TYPES = ['observation', 'malfunction', 'website', 'other'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const LIMITS = {
  summary: 200,
  details: 20_000,
  contact: 200,
  envEntries: 60,
  envKey: 80,
  envValue: 500,
  attachments: 8,
  attachmentName: 120,
  attachmentsTotal: 400_000,
  labels: 10,
};

export type ReportInput = {
  format?: number;
  type?: string;
  summary?: string;
  details?: string;
  case?: string;
  lat?: number;
  lon?: number;
  player?: string;
  contact?: string;
  source?: string;
  mod?: { id?: string; name?: string; version?: string };
  environment?: Record<string, string>;
  labels?: string[];
  attachments?: { name: string; text: string }[];
};

export type CleanReport = {
  type: ReportType;
  summary: string;
  details: string;
  case?: string;
  lat?: number;
  lon?: number;
  player?: string;
  contact?: string;
  source: string;
  mod?: { id?: string; name?: string; version?: string };
  environment?: Record<string, string>;
  labels?: string[];
  attachments?: { name: string; text: string }[];
};

const PLAYER_RE = /^[A-Za-z0-9_]{3,16}$/;
const CASE_RE = /^[A-Za-z0-9_-]{1,32}$/;
const SOURCE_RE = /^[a-z0-9][a-z0-9_.-]{0,31}$/;

function cut(s: string | undefined, n: number): string {
  return (s ?? '').trim().slice(0, n);
}

/* Checks and trims a report. Throws Error with a message a person can act on. */
export function cleanReport(r: ReportInput): CleanReport {
  if (r.format !== undefined && r.format !== 1) throw new Error('Unsupported report format. Send "format": 1.');
  const type = (REPORT_TYPES as readonly string[]).includes(r.type ?? '') ? (r.type as ReportType) : 'other';
  const summary = cut(r.summary, LIMITS.summary);
  const details = cut(r.details, LIMITS.details);
  if (!summary && !details) throw new Error('A report needs a summary or details.');
  const player = cut(r.player, 16);
  if (player && !PLAYER_RE.test(player)) throw new Error('Player name must be 3 to 16 letters, digits or underscores.');
  const kase = cut(r.case, 32);
  if (kase && !CASE_RE.test(kase)) throw new Error('Case number must be letters, digits, - or _.');
  const hasLat = typeof r.lat === 'number' && Number.isFinite(r.lat);
  const hasLon = typeof r.lon === 'number' && Number.isFinite(r.lon);
  if (hasLat !== hasLon) throw new Error('Give both latitude and longitude, or neither.');
  if (hasLat && (Math.abs(r.lat!) > 90 || Math.abs(r.lon!) > 180)) throw new Error('Latitude or longitude is out of range.');
  const source = SOURCE_RE.test(r.source ?? '') ? r.source! : 'web';

  let environment: Record<string, string> | undefined;
  if (r.environment) {
    environment = {};
    for (const [k, val] of Object.entries(r.environment).slice(0, LIMITS.envEntries)) {
      environment[cut(k, LIMITS.envKey)] = cut(String(val), LIMITS.envValue);
    }
  }
  let attachments: { name: string; text: string }[] | undefined;
  if (r.attachments && r.attachments.length) {
    attachments = [];
    let total = 0;
    for (const a of r.attachments.slice(0, LIMITS.attachments)) {
      const room = LIMITS.attachmentsTotal - total;
      if (room <= 0) break;
      const text = a.text.length > room ? a.text.slice(a.text.length - room) : a.text;
      total += text.length;
      attachments.push({ name: cut(a.name, LIMITS.attachmentName) || 'file.txt', text });
    }
  }
  const mod = r.mod
    ? { id: cut(r.mod.id, 64) || undefined, name: cut(r.mod.name, 80) || undefined, version: cut(r.mod.version, 64) || undefined }
    : undefined;
  return {
    type,
    summary: summary || '(no summary)',
    details,
    ...(kase ? { case: kase } : {}),
    ...(hasLat ? { lat: r.lat, lon: r.lon } : {}),
    ...(player ? { player } : {}),
    ...(cut(r.contact, LIMITS.contact) ? { contact: cut(r.contact, LIMITS.contact) } : {}),
    source,
    ...(mod ? { mod } : {}),
    ...(environment ? { environment } : {}),
    ...(r.labels?.length ? { labels: r.labels.slice(0, LIMITS.labels).map((l) => cut(l, 40)) } : {}),
    ...(attachments ? { attachments } : {}),
  };
}

/* FR-000123 */
export function reportRef(n: number): string {
  return `FR-${String(n).padStart(6, '0')}`;
}
