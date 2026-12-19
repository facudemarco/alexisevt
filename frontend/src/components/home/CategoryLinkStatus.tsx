"use client";

import { useLinkStatus } from "next/link";

export function CategoryLinkStatus() {
  const { pending } = useLinkStatus();

  return (
    <span
      role="status"
      className="pointer-events-none absolute inset-0 z-10 grid place-items-center"
    >
      {pending && (
        <span className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white shadow-lg">
          <span
            aria-hidden="true"
            className="size-4 rounded-full border-2 border-white/40 border-t-white motion-safe:animate-spin"
          />
          Abriendo opciones…
        </span>
      )}
    </span>
  );
}
