"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

// A screen that fails to draw is replaced by this, inside the shell: the
// menu, search and sign-out keep working. Nothing already saved is affected.
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto mt-10 max-w-lg rounded-card border border-border bg-surface p-8 text-center">
      <span className="mx-auto inline-flex size-12 items-center justify-center rounded-panel bg-bad-tint text-bad-ink">
        <AlertTriangle size={24} strokeWidth={2.25} aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-heading font-extrabold text-ink">This page couldn’t be shown</h1>
      <p className="mt-2 text-body text-ink-soft">
        Something went wrong while drawing it. Try again, or open another page from the menu. If it keeps happening,
        tell your administrator which page you were on.
      </p>
      <Button className="mt-5" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
