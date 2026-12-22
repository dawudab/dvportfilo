import Link from "next/link";
import { journey } from "@/content/journey";

/**
 * A retired address. It sends the visitor on at once, keeping old
 * /tour/#stop links working: the hash names the stop to open at.
 */
export function Redirect() {
  const hrefs = Object.fromEntries(journey().map((s) => [s.key, s.href]));
  const script = `var h=${JSON.stringify(hrefs)};location.replace(h[decodeURIComponent(location.hash.slice(1))]||"/")`;
  return (
    <>
      <meta httpEquiv="refresh" content="0; url=/" />
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <p style={{ padding: "2rem" }}>
        <Link href="/">Continue to the DV Labs Flight Deck</Link>
      </p>
    </>
  );
}
