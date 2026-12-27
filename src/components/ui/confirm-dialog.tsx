"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

import { useOverlayLayer } from "@/components/ui/overlay-stack";

// Shared confirmation modal for anything destructive or decision-committing
// (reject, remit, cancel, discard, etc.) — rendered via a portal to
// document.body so it always sits above the app shell. Only ever mounted
// in response to a client click (every call site conditionally renders it
// from state that starts false), so `document` is always available.
export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // Opened from a modal, Escape cancels this confirmation only.
  const isTop = useOverlayLayer();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && isTop()) onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel, isTop]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-[400px] rounded-card border border-border bg-surface p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="confirm-dialog-title" className="text-title font-extrabold text-ink">
          {title}
        </h2>
        <p className="mt-2 text-body text-ink-soft">{message}</p>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            autoFocus={tone === "danger"}
            className="rounded-btn border border-border min-h-10 px-4 py-2 text-body font-extrabold text-ink"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            autoFocus={tone !== "danger"}
            className={`rounded-btn min-h-10 px-4 py-2 text-body font-extrabold text-white ${
              tone === "danger" ? "bg-bad" : "bg-primary"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
