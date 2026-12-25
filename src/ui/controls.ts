import { HOME_KEY, SUN_KEY } from "@/content/journey";
import type { SettingName } from "@/flight/settings";
import type { PlateName, ScreenPage } from "@/flight/state";

/**
 * The flight's controls, in order: left to right on the desktop console, and
 * the order of the Tab key and of the text version. Each is a key on the
 * console (placed by cockpit/layout.ts):
 * - fly: a link to a stop, which the ship flies to;
 * - page: opens a page, and closes it again;
 * - switch: a setting, on or off.
 * On desktop they sit in one row; on phones each is on its own `panel`, in
 * front of the pilot or to one side. `phoneOnly` ones have no key on desktop.
 */
export type Control = { label: string; panel: PlateName; phoneOnly?: boolean } & (
  | { id: string; kind: "fly"; stop: string; href: string }
  | { id: string; kind: "page"; page: Exclude<ScreenPage, "flight" | "details"> }
  | { id: string; kind: "switch"; setting: SettingName }
);

export const controls: Control[] = [
  { id: "home", label: "Home", kind: "fly", stop: HOME_KEY, href: "/", panel: "center" },
  { id: "about", label: "About Derrick", kind: "fly", stop: SUN_KEY, href: "/about/", panel: "right" },
  { id: "starMap", label: "Star map", kind: "page", page: "starMap", panel: "center" },
  { id: "contact", label: "Contact", kind: "page", page: "contact", panel: "center" },
  { id: "motion", label: "Motion", kind: "switch", setting: "motion", panel: "left" },
  { id: "tilt", label: "Gyro", kind: "switch", setting: "tilt", panel: "left", phoneOnly: true },
  { id: "sound", label: "Sound", kind: "switch", setting: "sound", panel: "left" },
  { id: "credits", label: "Credits", kind: "page", page: "credits", panel: "right" },
];
