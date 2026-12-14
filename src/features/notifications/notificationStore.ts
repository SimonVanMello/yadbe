import { create } from 'zustand';

import { queryClient } from '../../app/queryClient';
import { selectActiveTab, useTabsStore } from '../../app/tabs/tabsStore';
import type { SavedConnection } from '../../ipc';
import {
  useToastStore,
  type ToastAction,
  type ToastItem,
  type ToastVariant,
} from '../../ui/toastStore';
import { connectionKeys } from '../connections/connectionStore';

/** Entries kept: the session's last notifications, not a history. Ported from yaggui. */
export const MAX_NOTIFICATIONS = 20;

export interface NotificationEntry {
  /** Id of the toast it comes from. */
  id: number;
  tone: ToastVariant;
  title: string;
  description?: string;
  /** Connection of the tab that was active when it was shown; `null` for the app itself. */
  connectionId: string | null;
  /** Its name at that moment (the connection may be renamed or deleted since). */
  connectionName: string | null;
  /** Milliseconds since the epoch. */
  at: number;
  /** The toast's button ("Retry", "Open"…), kept on the entry. */
  action?: ToastAction;
}

interface NotificationState {
  /** Newest first, at most `MAX_NOTIFICATIONS`. */
  entries: NotificationEntry[];
  /** Entries added since the popover was last opened. */
  unread: number;
  open: boolean;
  record: (entry: NotificationEntry) => void;
  update: (id: number, patch: Partial<Omit<NotificationEntry, 'id'>>) => void;
  setOpen: (open: boolean) => void;
  clear: () => void;
}

export const useNotificationStore = create<NotificationState>()((set) => ({
  entries: [],
  unread: 0,
  open: false,
  record: (entry) => {
    set((state) => ({
      entries: [entry, ...state.entries].slice(0, MAX_NOTIFICATIONS),
      // Seen at once when the popover is open; never more unread than entries listed.
      unread: state.open ? 0 : Math.min(state.unread + 1, MAX_NOTIFICATIONS),
    }));
  },
  update: (id, patch) => {
    set((state) => ({
      entries: state.entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    }));
  },
  setOpen: (open) => {
    set(open ? { open, unread: 0 } : { open });
  },
  clear: () => {
    set({ entries: [], unread: 0 });
  },
}));

/** The entry a toast becomes, tied to the connection of the active tab. */
export function notificationFromToast(
  toast: ToastItem,
  at: number,
  connectionId: string | null,
  nameOf: (connectionId: string) => string | null,
): NotificationEntry {
  return {
    id: toast.id,
    tone: toast.variant,
    title: toast.title,
    description: toast.description,
    connectionId,
    connectionName: connectionId === null ? null : nameOf(connectionId),
    at,
    action: toast.action,
  };
}

function connectionName(connectionId: string): string | null {
  const list = queryClient.getQueryData<{ connections: SavedConnection[] }>(connectionKeys.all);
  return list?.connections.find((saved) => saved.id === connectionId)?.definition.name ?? null;
}

let unsubscribe: (() => void) | undefined;

/**
 * Every toast shown becomes a notification entry, whether it is dismissed or not; a toast
 * changed while on screen (progress) changes its entry. Idempotent.
 */
export function startNotificationFeed(): () => void {
  if (unsubscribe) return unsubscribe;
  const off = useToastStore.subscribe((state, previous) => {
    const before = new Map(previous.toasts.map((toast) => [toast.id, toast]));
    const store = useNotificationStore.getState();
    for (const toast of state.toasts) {
      const old = before.get(toast.id);
      if (!old) {
        const { connectionId } = selectActiveTab(useTabsStore.getState());
        store.record(notificationFromToast(toast, Date.now(), connectionId, connectionName));
      } else if (old !== toast) {
        store.update(toast.id, {
          tone: toast.variant,
          title: toast.title,
          description: toast.description,
          action: toast.action,
        });
      }
    }
  });
  unsubscribe = () => {
    off();
    unsubscribe = undefined;
  };
  return unsubscribe;
}

/**
 * The tab clicking an entry goes to: one of its connection's tabs when the active tab is on
 * another connection (the active tab's own first), `null` when there is nothing to go to.
 */
export function notificationTarget(
  entry: Pick<NotificationEntry, 'connectionId'>,
  tabs: { tabs: readonly { id: string; connectionId: string | null }[]; activeTabId: string },
): string | null {
  if (entry.connectionId === null) return null;
  const active = tabs.tabs.find((tab) => tab.id === tabs.activeTabId);
  if (active?.connectionId === entry.connectionId) return null;
  return tabs.tabs.find((tab) => tab.connectionId === entry.connectionId)?.id ?? null;
}
