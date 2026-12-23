import { HOME_KEY, SUN_KEY } from "@/content/journey";
import type keys from "@/flight/cockpit/definition.json";
import type { ScreenPage } from "@/flight/state";

type KeyName = keyof (typeof keys)["keys"]["at"];

/**
 * The dashboard's controls, in order: left to right on the console, and the
 * order of the Tab key and of the text version. Each is a key on the console
 * (its `id` names its position in cockpit/definition.json):
 * - fly: a link to a stop, which the ship flies to;
 * - page: opens a page on the main screen, and closes it again;
 * - switch: a setting, on or off;
 * - look: on portrait screens, looks down at the dashboard, where the other
 *   controls sit on the main screen, and back up.
 */
export type Control =
  | { id: KeyName; label: string; kind: "fly"; stop: string; href: string }
  | { id: KeyName; label: string; kind: "page"; page: Exclude<ScreenPage, "flight" | "details" | "menu"> }
  | { id: KeyName; label: string; kind: "switch"; setting: "motion" | "sound" }
  | { id: KeyName; label: string; kind: "look" };

export const controls: Control[] = [
  { id: "home", label: "Home", kind: "fly", stop: HOME_KEY, href: "/" },
  { id: "about", label: "About Derrick", kind: "fly", stop: SUN_KEY, href: "/about/" },
  { id: "contact", label: "Contact", kind: "page", page: "contact" },
  { id: "starMap", label: "Star map", kind: "page", page: "starMap" },
  { id: "dash", label: "Dash", kind: "look" },
  { id: "motion", label: "Motion", kind: "switch", setting: "motion" },
  { id: "sound", label: "Sound", kind: "switch", setting: "sound" },
  { id: "credits", label: "Credits", kind: "page", page: "credits" },
];
