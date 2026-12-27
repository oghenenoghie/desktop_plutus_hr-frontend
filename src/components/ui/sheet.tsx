"use client";

import { Dialog as SheetPrimitive } from "radix-ui";
import { useRef } from "react";

import { cn } from "@/lib/utils";

// From shadcn/ui (MIT), in Ledger tokens. Only the left side is used: the
// phone and tablet navigation. Radix moves focus in, keeps Tab inside,
// closes on Escape and returns focus to the button that opened it.
export const Sheet = SheetPrimitive.Root;
export const SheetClose = SheetPrimitive.Close;
export const SheetTitle = SheetPrimitive.Title;
export const SheetDescription = SheetPrimitive.Description;

export function SheetContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content>) {
  // The sheet is opened from the top bar's button, not a Radix trigger, so
  // it has to remember for itself where to hand focus back.
  const opener = useRef<HTMLElement | null>(null);
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="fixed inset-0 z-50 animate-fade-in bg-black/50" />
      <SheetPrimitive.Content
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-full w-[min(20rem,calc(100vw-3rem))] animate-slide-in-left flex-col outline-none",
          className,
        )}
        onOpenAutoFocus={() => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}
        {...props}
      >
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}
