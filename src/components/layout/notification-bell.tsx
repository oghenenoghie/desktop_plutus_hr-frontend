"use client";

import { Bell } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { notificationsApi } from "@/lib/api/endpoints";
import { formatDate } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const unread = useApiResource(() => notificationsApi.unreadCount());
  const notifications = useApiResource(() => (open ? notificationsApi.mine() : Promise.resolve([])), [
    open,
  ]);

  async function markRead(id: string) {
    try {
      await notificationsApi.markRead(id);
      notifications.reload();
      unread.reload();
    } catch {
      // best-effort — the bell shouldn't surface a toast for this
    }
  }

  async function markAllRead() {
    try {
      await notificationsApi.markAllRead();
      notifications.reload();
      unread.reload();
    } catch {
      // best-effort
    }
  }

  const unreadCount = unread.data?.unread_count ?? 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        className="relative inline-flex size-11 items-center justify-center rounded-btn text-ink-soft transition-colors hover:bg-bg hover:text-ink data-[state=open]:bg-bg data-[state=open]:text-ink"
      >
        <Bell size={20} strokeWidth={2.25} aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-bad px-1 text-micro font-extrabold leading-none text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent aria-label="Notifications" className="w-[min(22rem,calc(100vw-1.5rem))]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-title font-extrabold text-ink">Notifications</span>
            {unreadCount > 0 ? (
              <Button size="sm" variant="secondary" onClick={markAllRead}>
                Mark all read
              </Button>
            ) : null}
          </div>
          <div className="max-h-96 overflow-y-auto p-2">
            {notifications.loading ? <LoadingState /> : null}
            {notifications.error ? <ErrorState message={notifications.error} /> : null}
            {notifications.data && notifications.data.length === 0 ? (
              <EmptyState label="No notifications yet." />
            ) : null}
            {notifications.data?.map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={() => markRead(notification.id)}
                className={`block w-full rounded-panel px-3 py-2.5 text-left text-body transition-colors hover:bg-bg ${
                  notification.read_at ? "text-ink-soft" : "text-ink"
                }`}
              >
                <div className="flex items-center gap-2">
                  {!notification.read_at ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  ) : null}
                  <span className="font-extrabold">{notification.title}</span>
                </div>
                {notification.body ? (
                  <p className="mt-1 line-clamp-2 text-ink-soft">{notification.body}</p>
                ) : null}
                <span className="mt-1 block text-caption font-semibold text-ink-soft">
                  {formatDate(notification.created_at)}
                </span>
              </button>
            ))}
          </div>
      </PopoverContent>
    </Popover>
  );
}
