import type { ProofType } from "@/content/types";

/** Visible placeholder for content we don't have yet. Never fill with guesses. */
export function NeedsContent({ what }: { what: string }) {
  return <span className="needs-content">[NEEDS CONTENT: {what}]</span>;
}

export function ProofBadge({ type }: { type: ProofType }) {
  return (
    <span className="proof-badge">
      <span className="visually-hidden">Proof type: </span>
      {type}
    </span>
  );
}

/** Mark external links for screen readers and sighted users alike. */
export function ExternalMark() {
  return (
    <>
      <span className="arrow" aria-hidden="true">
        ↗
      </span>
      <span className="visually-hidden"> (external site, opens in a new tab)</span>
    </>
  );
}
