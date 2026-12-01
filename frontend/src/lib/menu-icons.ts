import {
  AppWindow,
  Calculator,
  Palette,
  ShoppingBasket,
  ArrowLeftRight,
  BadgeCheck,
  Blocks,
  BookOpen,
  BookText,
  Box,
  Boxes,
  FlaskConical,
  BriefcaseBusiness,
  Bug,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarOff,
  ChartColumn,
  ChartLine,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Code,
  Component,
  Contact,
  Cpu,
  Crown,
  Database,
  Factory,
  FileText,
  FileClock,
  Fingerprint,
  FolderTree,
  History,
  Home,
  Image,
  Inbox,
  KeyRound,
  Landmark,
  Layers,
  Lightbulb,
  LayoutDashboard,
  LayoutGrid,
  MonitorSmartphone,
  LibraryBig,
  ListChecks,
  ListTree,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Network,
  Package,
  PackageOpen,
  PackagePlus,
  PackageSearch,
  Paperclip,
  Plug,
  Receipt,
  Route,
  Scale,
  ScanLine,
  ScrollText,
  Send,
  AtSign,
  Settings,
  ShieldCheck,
  Shield,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  FilePen,
  HardDrive,
  LayoutList,
  Video,
  Store,
  Tag,
  Target,
  Ruler,
  Timer,
  TrendingUp,
  Truck,
  Undo2,
  UserRound,
  GitBranch,
  Tags,
  Users,
  SquareDashed,
  SquareKanban,
  Warehouse,
// Ten names referenced by manifests that had no entry here (2026-07-31).
  Bell,
  CircleCheck,
  CircleAlert,
  CirclePlus,
  FilePlus,
  Flag,
  PackageCheck,
  PackageMinus,
  Trash2,
  Undo,
  Webhook,
  MessageSquarePlus,
  PackageX,
  Unplug,
// The three icon names `ModuleManifest.alerts[].icon` declares (2026-08-01).
  CircleX,
  PlugZap,
  TriangleAlert,
// Two more names declared by `shipping.manifest.ts`'s alerts (2026-08-03).
  CircleQuestionMark,
  Unlink,
  Link2,
// The "Cetak Label" item's icon (F7, 2026-08-13).
  Printer,
// Engineering rail (2026-09-22).
// Rilis · Apa yang Baru menu items (2026-09-23).
// Creative Studio + Afiliator & KOL menu (2026-10-09).
  CalendarDays,
  Clapperboard,
  Film,
  Gauge,
  Handshake,
  Images,
  Repeat,
  Sparkles,
  SwatchBook,
  Upload,
  UsersRound,
  MonitorPlay,
  Wand,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

/** Maps the server menu's `icon` string (from apps/api module manifests) to a lucide icon. */
const ITEM_ICONS: Record<string, LucideIcon> = {
  home: Home,
  "layout-dashboard": LayoutDashboard,
  users: Users,
  code: Code, // IT & Dev
  "app-window": AppWindow, // Aplikasi
  "git-branch": GitBranch, // Forgejo
  tags: Tags, // Kategori & Prioritas IT
  bug: Bug, // Laporan Bug
  lightbulb: Lightbulb, // Pengajuan Fitur
  "monitor-smartphone": MonitorSmartphone, // Aset IT
  monitor: MonitorPlay, // Layar Pantau
  shield: Shield,
  "file-text": FileText,
  briefcase: Briefcase,
  "briefcase-business": BriefcaseBusiness,
  "shield-check": ShieldCheck,
  "circle-alert": CircleAlert,
  "message-square-plus": MessageSquarePlus,
  "package-x": PackageX,
  unplug: Unplug,
  "building-2": Building2,
  megaphone: Megaphone,
  "link-2": Link2, // Pemetaan Akun Iklan
  mail: Mail, // Email Saya (webmail)
  "message-square": MessageSquare,
  "square-kanban": SquareKanban,
  "message-circle": MessageCircle,
  paperclip: Paperclip,
  send: Send,
  "at-sign": AtSign,
  image: Image,
  settings: Settings,
  database: Database,
  plug: Plug,
  key: KeyRound,
  history: History,
  warehouse: Warehouse,
  store: Store,
  inbox: Inbox, // Order Masuk (canonical order registry)
  "shopping-bag": ShoppingBag, // Kasir (POS) — manual/offline sales
  "price-tag": Tag, // Daftar Harga (price lists, WMS catalog)
  ruler: Ruler, // Ukuran Packing (dimensi dus per produk+qty)
  landmark: Landmark,
  crown: Crown,
  "clipboard-check": ClipboardCheck,
  target: Target, // OKR
  "scroll-text": FileText,
  "user-round": UserRound,
  user: UserRound,

  // WMS — information architecture per docs/wms2/PRD-WMS.md §5.
  "scan-line": ScanLine, // Workstation (★ the product's core)
  boxes: Boxes, // Stok
  route: Route, // Penelusuran Batch
  "sliders-horizontal": SlidersHorizontal, // Penyesuaian
  lock: Lock, // Hold & Release
  "arrow-left-right": ArrowLeftRight, // Transfer
  "package-plus": PackagePlus, // Replenishment
  blocks: Blocks, // Kitting
  "shopping-cart": ShoppingCart, // Purchasing
  truck: Truck, // ASN · Pengiriman
  "package-open": PackageOpen, // Penerimaan
  "badge-check": BadgeCheck, // Quality Control
  "undo-2": Undo2, // RTV · Retur
  "clipboard-list": ClipboardList, // Pesanan
  layers: Layers, // Perlu Tindakan
  "package-search": PackageSearch, // Proses
  package: Package, // Pengemasan · Produk
  "folder-tree": FolderTree, // Kategori
  "map-pin": MapPin, // Lokasi (Zona & Bin)
  factory: Factory, // Supplier
  box: Box, // Bahan Kemasan
  "list-checks": ListChecks, // Kode Alasan
  clock: Clock, // Umur Stok
  "chart-column": ChartColumn, // Analytics
  "chart-line": ChartLine, // Perencanaan PO
  "flask-conical": FlaskConical, // Performa Marketplace (Contoh)
  // Added 2026-07-31, see the import note above.
  "bar-chart": ChartColumn, // Laporan WMS
  bell: Bell, // WMS Notifications
  // Unclaimed since "Persetujuan PO" was removed, kept in the palette for a future item.
  "check-circle": CircleCheck,
  "circle-plus": CirclePlus, // Buat PO (WMS)
  "file-plus": FilePlus, // Buat PO (Pengadaan)
  flag: Flag, // Stok Awal (go-live opening balance)
  "package-minus": PackageMinus, // Pengeluaran Barang
  "package-check": PackageCheck, // Pengiriman per Produk
  "trash-2": Trash2, // Pemusnahan Stok
  undo: Undo, // Laporan Retur (laporan)
  webhook: Webhook, // Webhooks
  // Settings sections, one sidebar item each (settings.manifest.ts).
  "layout-list": LayoutList,
  "file-pen": FilePen,
  "hard-drive": HardDrive,
  video: Video,
  component: Component,

  // Finance/Accounting — IA per docs/accounting/accounting-tasks.md.
  "list-tree": ListTree, // Daftar Akun (CoA hierarki)
  "book-text": BookText, // Jurnal Manual
  "book-open": BookOpen, // Buku Besar
  scale: Scale, // Neraca Saldo
  "trending-up": TrendingUp, // Laba Rugi
  receipt: Receipt, // Bahan Pajak

  // HR — IA per docs/hr/PRD-HR.md §5.
  contact: Contact, // Data Karyawan (HR) · Pelanggan (Master)
  "file-clock": FileClock, // Kontrak Karyawan
  network: Network, // Struktur Organisasi (layar kelola HR)
  fingerprint: Fingerprint, // Absensi
  timer: Timer, // Lembur
  "calendar-off": CalendarOff, // Cuti & Izin · Hari Libur (HR calendar)
  "calendar-clock": CalendarClock, // Jadwal Kerja (HR calendar)

  // Omnichannel — IA per docs/omnichanel/PRD_Omnichannel_NaturaNest.md §8.
  "layout-grid": LayoutGrid, // Katalog Multi-Channel
  tag: Tag, // Harga & Promosi

  // CRM/Marketing/Direksi — dummy menus, no PRD yet (see SpeculativePlaceholder).

  // Alert type icons (ModuleManifest.alerts[].icon) — order.manifest.ts / gateway.manifest.ts.
  "x-circle": CircleX, // order.cancelled
  "triangle-alert": TriangleAlert, // gateway.event_failed
  "plug-zap": PlugZap, // gateway.connection_degraded
  // Added 2026-08-03 — shipping.manifest.ts alerts.
  "circle-question-mark": CircleQuestionMark, // shipping.unknown_method
  unlink: Unlink, // shipping.unmatched_event
  printer: Printer, // Cetak Label (WMS fulfillment label station)

  // Creative Studio + Afiliator & KOL (marketing.manifest.ts).
  "calendar-days": CalendarDays,
  clapperboard: Clapperboard,
  film: Film,
  gauge: Gauge,
  handshake: Handshake,
  images: Images,
  repeat: Repeat,
  sparkles: Sparkles,
  "swatch-book": SwatchBook,
  upload: Upload,
  "users-round": UsersRound,
  wand: Wand,
};

export function menuIcon(name: string | null | undefined, route?: string): LucideIcon {
  // Normalize Gateway's Konfigurasi to Settings so both Gateway and KiriminAja Konfigurasi are consistent
  if (route === "/integrations/gateway" && (name === "plug" || !name)) {
    return Settings;
  }
  return (name && ITEM_ICONS[name]) || SquareDashed;
}

/** Rail icon for a top-level menu section (module). */
const SECTION_ICONS: Record<string, LucideIcon> = {
  approvals: ClipboardCheck,
  // Current sections (server menu is grouped into business domains).
  core: Cpu, // administrasi platform (Users/Roles/Audit Log/Settings/API Key) — bukan "komponen"
  integrations: Plug, // third-party provider integrations (gateway, shipping)
  master: LibraryBig, // data acuan bersama (produk/kategori/toko/harga) — pustaka, bukan basis data
  procurement: ShoppingCart, // purchasing / PO / ASN / RTV — split out of wms 2026-07-20
  wms: Warehouse, // warehouse management
  finance: Landmark, // finance report tools
  accounting: Calculator, // ledger, journals, period close
  hr: BriefcaseBusiness, // kepegawaian. TIDAK boleh Users: identity.manifest.ts sudah memakai
  // that icon belongs to the core "Users" item, and two meanings must not share one glyph.
  direksi: Crown, // executive / cross-domain
  marketing: Palette, // Creative Studio; Megaphone already marks Pengumuman
  marketplace: ShoppingBasket, // Store is the Toko item, ShoppingBag is Kasir
  itdev: Code, // same glyph as the IT & Dev module icon
  email: Mail, // same glyph as the Email Saya item
  collab: SquareKanban, // Kolaborasi boards
  // One person, not a group: this rail is the signed-in employee's own pages.
  me: UserRound,
};

export function sectionIcon(key: string): LucideIcon {
  return SECTION_ICONS[key] ?? LayoutGrid;
}
