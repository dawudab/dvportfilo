"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { playBlackHole } from "@/scene/bus";

/**
 * A link home. With motion on and the scene running, it first plays the
 * black-hole finale. Without JavaScript it is a plain link to "/". Calling preventDefault in
 * onClick stops Link's own navigation until the finale has played.
 */
export function BlackHoleLink({
  children,
  className,
  onNavigate,
}: {
  children: React.ReactNode;
  className?: string;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <Link
      href="/"
      className={className}
      aria-busy={busy || undefined}
      onClick={async (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        onNavigate?.();
        await playBlackHole();
        router.push("/");
      }}
    >
      {children}
    </Link>
  );
}
