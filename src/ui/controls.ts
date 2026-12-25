import { HOME_KEY, SUN_KEY } from "@/content/journey";
import type { ScreenPage } from "@/flight/state";

/**
 * The flight's controls, in order: left to right on the desktop console, and
 * the order of the Tab key and of the text version. Each is:
 * - fly: a link to a stop, which the ship flies to;
 * - page: opens a page, and closes it again;
 * - switch: a setting, on or off.
 * On desktop each is a key on the console (placed by cockpit/layout.ts). On phones each sits on the bar under the ship
 * screen or in its Menu page (`phone`); Menu itself is a phone-only control.
 */
export type Control = { label: string; phone: "bar" | "menu" } & (
  | { id: string; kind: "fly"; stop: string; href: string }
  | { id: string; kind: "page"; page: Exclude<ScreenPage, "flight" | "details" | "menu"> }
  | { id: string; kind: "switch"; setting: "motion" | "sound" }
  | { id: "menu"; kind: "menu" }
);

export const controls: Control[] = [
  { id: "home", label: "Home", kind: "fly", stop: HOME_KEY, href: "/", phone: "bar" },
  { id: "about", label: "About Derrick", kind: "fly", stop: SUN_KEY, href: "/about/", phone: "menu" },
  { id: "starMap", label: "Star map", kind: "page", page: "starMap", phone: "bar" },
  { id: "contact", label: "Contact", kind: "page", page: "contact", phone: "bar" },
  { id: "motion", label: "Motion", kind: "switch", setting: "motion", phone: "menu" },
  { id: "sound", label: "Sound", kind: "switch", setting: "sound", phone: "menu" },
  { id: "credits", label: "Credits", kind: "page", page: "credits", phone: "menu" },
  { id: "menu", label: "Menu", kind: "menu", phone: "bar" },
];
