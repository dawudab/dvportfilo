import { getMotion, setMotion, subscribeMotion } from "./motion";
import { getSound, setSound, subscribeSound } from "./sound";
import { getTilt, setTilt, subscribeTilt } from "./tilt";

type OnOff = "on" | "off";
type Setting = { get: () => OnOff; set: (value: OnOff) => void; subscribe: (listener: () => void) => () => void; initial: OnOff };

/** The settings that the console's switches turn on and off. `initial` is what the page is built with, before the visitor's own is known. */
export const settings = {
  motion: { get: getMotion, set: setMotion, subscribe: subscribeMotion, initial: "on" },
  tilt: { get: getTilt, set: setTilt, subscribe: subscribeTilt, initial: "on" },
  sound: { get: getSound, set: setSound, subscribe: subscribeSound, initial: "off" },
} satisfies Record<string, Setting>;

export type SettingName = keyof typeof settings;
