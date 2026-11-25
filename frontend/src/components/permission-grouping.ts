import type { components } from "@/lib/api-types";

export type PermissionItem = components["schemas"]["PermissionResponseDto"];

/** The subset of a Feature this module needs — kept structural so both callers can pass their own query result. */
export interface FeatureMeta {
  key: string;
  label: string;
  category: string | null;
}

/** Satu menu sidebar, sebagaimana dibutuhkan pengelompokan ini. */
export interface MenuCatalogItem {
  key: string;
  label: string;
  groupLabel: string | null;
  requiredPermission: string | null;
}

/** Satu rail sidebar. */
export interface MenuCatalogSection {
  key: string;
  label: string;
  items: MenuCatalogItem[];
}

/** One checkbox: a key plus any alias twins the registry treats as the same capability. */
export interface PermissionRow {
  /** The canonical key, or the key itself for a deprecated row. */
  key: string;
  /** Every key this row grants, ticked and cleared together. */
  keys: string[];
  description: string | null;
  deprecated: boolean;
  replacedBy: string | null;
}

/** One feature's card inside a rail. */
export interface PermissionGroup {
  key: string;
  label: string;
  /** Live rows first, deprecated ones after. */
  rows: PermissionRow[];
  /** Every key under the card, flattened, in row order. */
  items: PermissionItem[];
}

/** One rail with its feature cards. */
export interface RailGroup {
  key: string;
  label: string;
  groups: PermissionGroup[];
  /** Every permission under this rail, already flattened — used by "select all" and by the counts. */
  items: PermissionItem[];
}

/** The last rail, for permissions that gate no menu at all. */
const RAIL_OTHERS = { key: "__lainnya__", label: "Lainnya" };

/** "Menunggu Persetujuan": a queue gated by other domains' approve keys. */
const APPROVALS_RAIL_KEY = "approvals";

/** Manifest categories are stable domain names, while sidebar rails use localized labels. */
const CATEGORY_RAIL: Record<string, { key: string; label: string }> = {
  "identity & access": { key: "core", label: "Core System" },
  system: { key: "core", label: "Core System" },
  content: { key: "core", label: "Core System" },
  organization: { key: "core", label: "Core System" },
  "self service": { key: "me", label: "Ruang Karyawan" },
  wms: { key: "wms", label: "WMS" },
  finance: { key: "finance", label: "Keuangan" },
  accounting: { key: "accounting", label: "Akuntansi" },
  hr: { key: "hr", label: "Kepegawaian" },
  procurement: { key: "procurement", label: "Pengadaan" },
  master: { key: "master", label: "Master" },
  store: { key: "master", label: "Master" },
  order: { key: "master", label: "Master" },
  executive: { key: "direksi", label: "Direksi" },
};

/** Permission namespace is the primary owner for permissions which do not gate a menu. */
const DOMAIN_RAIL: Record<string, { key: string; label: string }> = {
  core: { key: "core", label: "Core System" },
  iam: { key: "core", label: "Core System" },
  org: { key: "core", label: "Core System" },
  system: { key: "core", label: "Core System" },
  announcements: { key: "core", label: "Core System" },
  audit: { key: "core", label: "Core System" },
  integrations: { key: "integrations", label: "Integrasi" },
  gateway: { key: "integrations", label: "Integrasi" },
  shipping: { key: "integrations", label: "Integrasi" },
  master: { key: "master", label: "Master" },
  order: { key: "master", label: "Master" },
  procurement: { key: "procurement", label: "Pengadaan" },
  wms: { key: "wms", label: "WMS" },
  finance: { key: "finance", label: "Keuangan" },
  accounting: { key: "accounting", label: "Akuntansi" },
  hr: { key: "hr", label: "Kepegawaian" },
  me: { key: "me", label: "Ruang Karyawan" },
  direksi: { key: "direksi", label: "Direksi" },
  marketing: { key: "marketing", label: "Pemasaran" },
  marketplace: { key: "marketplace", label: "Marketplace" },
  itdev: { key: "itdev", label: "IT & Dev" },
  collab: { key: "collab", label: "Kolaborasi" },
  email: { key: "email", label: "Email" },
};

const permissionParts = (key: string) => {
  const [domain = "", resource = "lainnya"] = key.split(".");
  return { domain: domain.toLowerCase(), resource: resource.toLowerCase() };
};

const resourceOf = (key: string) => {
  const { domain, resource } = permissionParts(key);
  return `${domain}.${resource}`;
};

/** The rail a permission is filed under, with its menu's sidebar position. */
interface MenuTarget {
  railKey: string;
  railLabel: string;
  order: number;
}

const match = (p: PermissionItem, featureLabel: string, q: string) =>
  !q ||
  p.key.toLowerCase().includes(q) ||
  (p.description ?? "").toLowerCase().includes(q) ||
  featureLabel.toLowerCase().includes(q);

/** Twins share a row unless one is deprecated: a deprecated key always stands alone. */
const rowIdOf = (p: PermissionItem) => p.key;

const toRow = (members: PermissionItem[]): PermissionRow => {
  const first = members[0]!;
  const key = first.key;
  // A synthetic twin's description is generated English; prefer the declared key's own text.
  const described =
    members.find((m) => m.key !== key && m.description) ?? members.find((m) => m.description);
  const keys = members
    .map((m) => m.key)
    .toSorted((a, b) => (a === key ? -1 : b === key ? 1 : a.localeCompare(b)));
  return {
    key,
    keys,
    description: described?.description ?? null,
    deprecated: false,
    replacedBy: null,
  };
};

/** The line a deprecated row carries under its key. */
export const deprecationNote = (row: PermissionRow) =>
  row.replacedBy ? `Usang — pakai ${row.replacedBy}` : "Usang — tanpa pengganti";

type CardDraft = PermissionGroup & { order: number };

/** Groups the permission catalogue into Rail → feature card → row, rails in sidebar order. */
export function groupPermissionsByRail({
  permissions,
  features,
  sections,
  query,
}: {
  permissions: PermissionItem[];
  features: FeatureMeta[];
  sections: MenuCatalogSection[];
  query: string;
}): RailGroup[] {
  const featureByKey = new Map(features.map((f) => [f.key, f]));
  const q = query.trim().toLowerCase();

  // A permission's rail comes from the menu gated by its own `domain.resource`, else its feature's.
  const resourceToMenu = new Map<string, MenuTarget>();
  const featureToMenu = new Map<string, MenuTarget>();
  const exactToMenu = new Map<string, MenuTarget>();
  const permissionToFeature = new Map(permissions.map((p) => [p.key, p.featureKey]));
  let menuIndex = 0;

  // Pass one takes only menus in the permission's own rail, so a cross-rail menu never wins first.
  for (const homeOnly of [true, false]) {
    for (const section of sections) {
      for (const item of section.items) {
        menuIndex += 1;
        if (!item.requiredPermission) continue;
        const { domain } = permissionParts(item.requiredPermission);
        if (homeOnly && DOMAIN_RAIL[domain]?.key !== section.key) continue;
        const target: MenuTarget = {
          railKey: section.key,
          railLabel: section.label,
          order: menuIndex,
        };
        if (!exactToMenu.has(item.requiredPermission)) exactToMenu.set(item.requiredPermission, target);
        // An approval queue takes only the key that gates it; its siblings stay in their own rail.
        if (section.key === APPROVALS_RAIL_KEY) continue;
        const resource = resourceOf(item.requiredPermission);
        if (!resourceToMenu.has(resource)) resourceToMenu.set(resource, target);
        const featureKey = permissionToFeature.get(item.requiredPermission);
        if (featureKey && !featureToMenu.has(featureKey)) featureToMenu.set(featureKey, target);
      }
    }
  }

  const targetOf = (p: PermissionItem) =>
    resourceToMenu.get(resourceOf(p.key)) ??
    exactToMenu.get(p.key) ??
    featureToMenu.get(p.featureKey);

  // Rails are built in sidebar order first, so one emptied by filtering keeps its place.
  const rails = new Map<string, { key: string; label: string; cards: CardDraft[] }>();
  const ensureRail = (key: string, label: string) => {
    const found = rails.get(key);
    if (found) return found;
    const rail = { key, label, cards: [] as CardDraft[] };
    rails.set(key, rail);
    return rail;
  };
  for (const section of sections) ensureRail(section.key, section.label);

  const rowMembers = new Map<string, PermissionItem[]>();
  for (const p of permissions) {
    const id = rowIdOf(p);
    rowMembers.set(id, [...(rowMembers.get(id) ?? []), p]);
  }

  const cards = new Map<string, CardDraft>();
  for (const members of rowMembers.values()) {
    // Search keeps or drops a whole row, so a twin is never shown without its partner.
    const hit = members.some((m) =>
      match(m, featureByKey.get(m.featureKey)?.label ?? m.featureKey, q),
    );
    if (!hit) continue;
    const anchor = members.find((m) => targetOf(m)) ?? members[0]!;
    const target = targetOf(anchor);
    const feature = featureByKey.get(anchor.featureKey);
    const domainRail = DOMAIN_RAIL[permissionParts(anchor.key).domain];
    const categoryRail = feature?.category
      ? CATEGORY_RAIL[feature.category.trim().toLowerCase()]
      : undefined;
    const railRef = target
      ? { key: target.railKey, label: target.railLabel }
      : (domainRail ?? categoryRail ?? RAIL_OTHERS);
    const rail = ensureRail(railRef.key, railRef.label);

    const cardKey = `${rail.key}/${anchor.featureKey}`;
    let card = cards.get(cardKey);
    if (!card) {
      card = {
        key: cardKey,
        label: feature?.label ?? anchor.featureKey,
        rows: [],
        items: [],
        order: Number.POSITIVE_INFINITY,
      };
      cards.set(cardKey, card);
      rail.cards.push(card);
    }
    if (target) card.order = Math.min(card.order, target.order);
    card.rows.push(toRow(members));
  }

  const byKey = new Map(permissions.map((p) => [p.key, p]));
  const result: RailGroup[] = [];
  for (const rail of rails.values()) {
    if (rail.cards.length === 0) continue;
    // A card sits where its first menu sits in the sidebar; cards with no menu trail by label.
    const groups = rail.cards
      .toSorted((a, b) => a.order - b.order || a.label.localeCompare(b.label))
      .map((card): PermissionGroup => {
        const rows = card.rows.toSorted(
          (a, b) => Number(a.deprecated) - Number(b.deprecated) || a.key.localeCompare(b.key),
        );
        const items = rows.flatMap((r) => r.keys.map((k) => byKey.get(k)!));
        return { key: card.key, label: card.label, rows, items };
      });
    result.push({ key: rail.key, label: rail.label, groups, items: groups.flatMap((g) => g.items) });
  }

  // "Lainnya" selalu terakhir, apa pun urutan penemuannya.
  const other = result.filter((r) => r.key === RAIL_OTHERS.key);
  return [...result.filter((r) => r.key !== RAIL_OTHERS.key), ...other];
}
