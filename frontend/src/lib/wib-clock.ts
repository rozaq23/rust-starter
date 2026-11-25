// WIB is a fixed UTC+7: the company works one clock, whatever zone the browser is in.
const WIB_OFFSET_MS = 7 * 3_600_000;

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const GREETINGS = ["Selamat pagi", "Selamat siang", "Selamat sore", "Selamat malam"];
const SHIFT_LINES = [
  "Shift pagi dimulai. Antrean gudang menunggu.",
  "Separuh hari berjalan. Kurir menjemput sore.",
  "Menjelang tutup hari. Selesaikan pengiriman.",
  "Shift malam. Pesanan baru diproses besok pagi.",
];

/** The moment read as a WIB wall clock, through the UTC getters. */
function wib(now: Date): Date {
  return new Date(now.getTime() + WIB_OFFSET_MS);
}

/** 0 pagi (before 11), 1 siang (before 15), 2 sore (before 18), 3 malam. */
function band(now: Date): number {
  const hour = wib(now).getUTCHours();
  if (hour < 11) return 0;
  if (hour < 15) return 1;
  if (hour < 18) return 2;
  return 3;
}

export function wibGreeting(now: Date): string {
  return GREETINGS[band(now)];
}

export function wibShiftLine(now: Date): string {
  return SHIFT_LINES[band(now)];
}

export function wibClock(now: Date): { hours: string; minutes: string } {
  const d = wib(now);
  return {
    hours: String(d.getUTCHours()).padStart(2, "0"),
    minutes: String(d.getUTCMinutes()).padStart(2, "0"),
  };
}

export function wibDate(now: Date): string {
  const d = wib(now);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** The greeting for this moment; kept out of render so the form calls it once. */
export function greetingNow(): string {
  return wibGreeting(new Date());
}

/** Today's WIB date line; kept out of render like greetingNow. */
export function wibDateNow(): string {
  return wibDate(new Date());
}
