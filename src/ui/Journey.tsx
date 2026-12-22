import { journey, type Stop } from "@/content/journey";
import { getCategory, getProject } from "@/content/projects";
import { DWELL, FALL, legLength } from "@/flight/timing";
import { FlightDriver } from "./FlightDriver";
import { BlackHoleText, PlanetText, ProjectText, SunText } from "./StopText";
import { TitleScreen } from "./TitleScreen";
import styles from "./Journey.module.css";

/**
 * Every stop's text, in journey order. Each URL renders the same journey and
 * marks its own stop as current. With the flight running, each stop's text
 * appears on the glass while the ship is there, and each stop's section gives
 * its stretch of the journey its scroll distance. Without the flight, the page
 * is a plain text version of the current stop.
 */
export function Journey({ current }: { current: string }) {
  const stops = journey();
  return (
    <>
      {stops.map((stop, i) => {
        const next = stops[i + 1];
        const span = DWELL[stop.scene] + (next ? legLength(stop.scene, next.scene) : FALL + 1);
        const isCurrent = stop.key === current;
        return (
          <section
            key={stop.key}
            id={stop.key}
            data-stop={i}
            data-span={span}
            data-current={isCurrent || undefined}
            data-scene={stop.scene}
            className={styles.stop}
            style={{ "--span": span } as React.CSSProperties}
          >
            <div className={`${styles.glass} ${styles[stop.scene]}`} data-glass>
              <StopText stop={stop} level={isCurrent ? 1 : 2} />
            </div>
          </section>
        );
      })}
      <div id="scroll-cue" className={styles.cue} aria-hidden="true">
        Scroll to fly <span className={styles.chevron} />
      </div>
      <div id="flight-fade" className={styles.fade} aria-hidden="true" />
      <FlightDriver />
    </>
  );
}

function StopText({ stop, level }: { stop: Stop; level: 1 | 2 }) {
  if (stop.scene === "home") return <TitleScreen level={level} />;
  if (stop.scene === "planet" && stop.category) return <PlanetText category={getCategory(stop.category)} level={level} />;
  if (stop.scene === "project" && stop.category && stop.project) {
    const project = getProject(stop.category, stop.project);
    return project ? <ProjectText project={project} level={level} /> : null;
  }
  if (stop.scene === "sun") return <SunText level={level} />;
  return <BlackHoleText />;
}
