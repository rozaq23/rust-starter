const PROJECT_PAGE = /^\/marketing\/creative-studio\/workspaces\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/iu;

/** A Creative Studio project page, where the project menu takes over from the app menu. */
export const isFocusRoute = (pathname: string): boolean => PROJECT_PAGE.test(pathname);

/** The module panel opens for a module route, except on a project page. */
export const panelOpenFor = (activeFromRoute: string | undefined, focus: boolean): boolean => !focus && activeFromRoute !== undefined;

export const LIBRARY_ROUTE = "/marketing/creative-studio/products";

// Produk dan aset needs no check: the branch only shows under its own, already-filtered menu row.
const LIBRARY_BRANCH = [
  { label: "Karakter", route: "/marketing/talents", permission: "marketing.talent.read" },
  { label: "Latar", route: "/marketing/creative-studio/locations", permission: "marketing.creative-location.read" },
  { label: "Produk dan aset", route: LIBRARY_ROUTE, permission: null },
] as const;

/** Pustaka's libraries shown on a project page, minus those the user may not read. */
export const libraryBranch = (can: (permission: string) => boolean) => LIBRARY_BRANCH.filter((b) => b.permission === null || can(b.permission));
