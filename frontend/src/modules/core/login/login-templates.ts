import { lazy } from "react";

// Order is the spec's §5 table; each loads only when picked, so only its image downloads.
export const LOGIN_TEMPLATES = [
  lazy(() => import("./templates/path-template").then((m) => ({ default: m.PathTemplate }))),
  lazy(() => import("./templates/clock-template").then((m) => ({ default: m.ClockTemplate }))),
  lazy(() => import("./templates/vine-template").then((m) => ({ default: m.VineTemplate }))),
  lazy(() => import("./templates/summit-template").then((m) => ({ default: m.SummitTemplate }))),
  lazy(() => import("./templates/dawn-template").then((m) => ({ default: m.DawnTemplate }))),
  lazy(() => import("./templates/rain-template").then((m) => ({ default: m.RainTemplate }))),
  lazy(() => import("./templates/map-template").then((m) => ({ default: m.MapTemplate }))),
  lazy(() => import("./templates/terrace-template").then((m) => ({ default: m.TerraceTemplate }))),
  lazy(() => import("./templates/city-template").then((m) => ({ default: m.CityTemplate }))),
  lazy(() => import("./templates/wordmark-template").then((m) => ({ default: m.WordmarkTemplate }))),
] as const;
