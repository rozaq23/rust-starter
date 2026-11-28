/** Lucide's Leaf (24×24, stroked): the same mark the rail shows as the home button. */
const LEAF = [
  "M11 20a10 10 0 0010-10 25.9 25.9 0 00-1.04-7.281 1 1 0 00-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0011 20",
  "M2 21a5 5 0 012.911-4.544C7.613 15.212 8.351 15.24 11 13",
];

/** Any CSS colour (oklch, color-mix, …) as `#rrggbb`, which every favicon renderer reads. */
function toHex(color: string, fallback: string): string {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!ctx || !color) return fallback;
  ctx.fillStyle = fallback;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** The Leaf on a square in the current theme: its primary colour, and corners from `--radius`. */
export function themedFavicon(): string {
  const css = getComputedStyle(document.documentElement);
  const bg = toHex(css.getPropertyValue("--primary").trim(), "#5b3fa0");
  const fg = toHex(css.getPropertyValue("--primary-foreground").trim(), "#ffffff");
  const rx = Math.min(16, Math.round((Number.parseFloat(css.getPropertyValue("--radius")) || 0) * 26));
  const paths = LEAF.map((d) => `<path d="${d}"/>`).join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="${bg}"/>` +
    `<g transform="translate(9 9) scale(1.9)" fill="none" stroke="${fg}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Points the page's `<link rel="icon">` at `href`. */
export function setFavicon(href: string) {
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!icon) {
    icon = document.createElement("link");
    icon.rel = "icon";
    document.head.appendChild(icon);
  }
  icon.removeAttribute("type");
  if (icon.href !== href) icon.href = href;
}
