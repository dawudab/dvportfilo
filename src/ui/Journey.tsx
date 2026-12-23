import { detailsId, journey, type Stop } from "@/content/journey";
import { getCategory, getProject, hasDetails } from "@/content/projects";
import { DWELL, FALL, legLength } from "@/flight/timing";
import { FlightDriver } from "./FlightDriver";
import { BlackHoleText, PlanetText, ProjectDetails, ProjectText, SunDetails, SunText } from "./StopText";
import { TitleScreen } from "./TitleScreen";
import styles from "./Journey.module.css";

/**
 * Every stop's text, in journey order. Each URL renders the same journey and
 * marks its own stop as current. With the flight running, each stop's text
 * appears on the glass and its details on the main screen while the ship is
 * there, and each stop's section gives its stretch of the journey its scroll
 * distance. Without the flight, the page is a plain text version of the
 * current stop.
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
            <div className={`${styles.glass} ${styles[stop.scene]}`} data-glass data-surface={stop.scene === "home" ? "title" : "window"}>
              <StopText stop={stop} level={isCurrent ? 1 : 2} />
            </div>
            <Details stop={stop} level={isCurrent ? 1 : 2} />
          </section>
        );
      })}
      <div id="scroll-cue" className={styles.cue} aria-hidden="true" data-surface="window">
        Scroll to fly <span className={styles.chevron} />
      </div>
      <div id="flight-fade" className={styles.fade} aria-hidden="true" />
      <FlightDriver />
    </>
  );
}

/** A stop's details: on the dashboard's main screen while the ship is there; after its window text in the text version. */
function Details({ stop, level }: { stop: Stop; level: 1 | 2 }) {
  const project = stop.scene === "project" && stop.category && stop.project ? getProject(stop.category, stop.project) : undefined;
  if (!(project && hasDetails(project)) && stop.scene !== "sun") return null;
  return (
    <div id={detailsId(stop.key)} className={styles.details} tabIndex={-1} data-details data-surface="screen">
      {project ? <ProjectDetails project={project} level={level} /> : <SunDetails level={level} />}
    </div>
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
