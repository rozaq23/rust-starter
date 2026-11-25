import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";

import type { WelcomeQuote } from "./welcome-quotes";

/** What every welcome template receives. */
export type WelcomeTemplateProps = {
  greeting: string;
  firstName: string;
  date: string;
  quote: WelcomeQuote;
};

// Order is the spec's §5 table; each loads only when picked.
export const WELCOME_TEMPLATES: readonly LazyExoticComponent<ComponentType<WelcomeTemplateProps>>[] = [
  lazy(() => import("./templates/hologram-template").then((m) => ({ default: m.HologramTemplate }))),
  lazy(() => import("./templates/particles-template").then((m) => ({ default: m.ParticlesTemplate }))),
  lazy(() => import("./templates/orbit-template").then((m) => ({ default: m.OrbitTemplate }))),
  lazy(() => import("./templates/terrain-template").then((m) => ({ default: m.TerrainTemplate }))),
  lazy(() => import("./templates/network-template").then((m) => ({ default: m.NetworkTemplate }))),
  lazy(() => import("./templates/hud-template").then((m) => ({ default: m.HudTemplate }))),
  lazy(() => import("./templates/globe-template").then((m) => ({ default: m.GlobeTemplate }))),
  lazy(() => import("./templates/waves-template").then((m) => ({ default: m.WavesTemplate }))),
  lazy(() => import("./templates/portal-template").then((m) => ({ default: m.PortalTemplate }))),
  lazy(() => import("./templates/galaxy-template").then((m) => ({ default: m.GalaxyTemplate }))),
];
