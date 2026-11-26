// Wall-clock helpers that follow the app's settings (Pengaturan Sistem → Tampilan):
// every date and greeting uses the configured time zone, whatever zone the browser is in.
// SettingsProvider calls `configureClock` once the public settings load.

let timeZone = "Asia/Jakarta";
let dateFormat = "dd/MM/yyyy";

export function configureClock(options: { timeZone: string; dateFormat: string }): void {
  timeZone = options.timeZone;
  dateFormat = options.dateFormat;
}

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const GREETINGS = ["Selamat pagi", "Selamat siang", "Selamat sore", "Selamat malam"];
const DAY_LINES = [
  "Awali hari dengan prioritas yang jelas.",
  "Separuh hari berjalan. Tetap fokus.",
  "Menjelang akhir hari. Rapikan yang tersisa.",
  "Sudah malam. Sisanya bisa menunggu besok.",
];
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The moment as read on a clock in the configured time zone. */
function wall(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      weekday: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    weekday: WEEKDAYS_EN.indexOf(parts.weekday),
    year: Number(parts.year),
    month: Number(parts.month) - 1,
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/** 0 pagi (before 11), 1 siang (before 15), 2 sore (before 18), 3 malam. */
function band(now: Date): number {
  const { hour } = wall(now);
  if (hour < 11) return 0;
  if (hour < 15) return 1;
  if (hour < 18) return 2;
  return 3;
}

export function greetingAt(now: Date): string {
  return GREETINGS[band(now)];
}

export function dayLineAt(now: Date): string {
  return DAY_LINES[band(now)];
}

export function clockAt(now: Date): { hours: string; minutes: string } {
  const { hour, minute } = wall(now);
  return { hours: String(hour).padStart(2, "0"), minutes: String(minute).padStart(2, "0") };
}

/** e.g. "Rabu, 26 November 2026". */
export function longDateAt(now: Date): string {
  const d = wall(now);
  return `${DAYS[d.weekday]}, ${d.day} ${MONTHS[d.month]} ${d.year}`;
}

/** The greeting for this moment; kept out of render so the form calls it once. */
export function greetingNow(): string {
  return greetingAt(new Date());
}

/** Today's long date; kept out of render like greetingNow. */
export function longDateNow(): string {
  return longDateAt(new Date());
}

/** A timestamp in the configured date format and time zone, e.g. "26/11/2026 14:05". */
export function formatDateTime(value: string | Date, withTime = true): string {
  const d = wall(typeof value === "string" ? new Date(value) : value);
  const dd = String(d.day).padStart(2, "0");
  const mm = String(d.month + 1).padStart(2, "0");
  const date =
    dateFormat === "yyyy-MM-dd"
      ? `${d.year}-${mm}-${dd}`
      : dateFormat === "dd MMM yyyy"
        ? `${dd} ${MONTHS_SHORT[d.month]} ${d.year}`
        : `${dd}/${mm}/${d.year}`;
  if (!withTime) return date;
  return `${date} ${String(d.hour).padStart(2, "0")}:${String(d.minute).padStart(2, "0")}`;
}
