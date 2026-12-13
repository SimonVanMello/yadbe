import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useTabsStore } from '../../app/tabs/tabsStore';
import { toast, useToastStore } from '../../ui/toastStore';
import {
  MAX_NOTIFICATIONS,
  notificationTarget,
  startNotificationFeed,
  useNotificationStore,
  type NotificationEntry,
} from './notificationStore';

function entry(patch: Partial<NotificationEntry> = {}): NotificationEntry {
  return {
    id: 1,
    tone: 'info',
    title: 'Done',
    connectionId: 'c1',
    connectionName: 'local',
    at: 0,
    ...patch,
  };
}

describe('notification store', () => {
  beforeEach(() => {
    useNotificationStore.setState({ entries: [], unread: 0, open: false });
  });

  it('keeps the newest entries first, at most 20', () => {
    for (let id = 1; id <= MAX_NOTIFICATIONS + 5; id++) {
      useNotificationStore.getState().record(entry({ id }));
    }
    const { entries, unread } = useNotificationStore.getState();
    expect(entries).toHaveLength(MAX_NOTIFICATIONS);
    expect(entries[0]?.id).toBe(MAX_NOTIFICATIONS + 5);
    expect(entries.at(-1)?.id).toBe(6);
    expect(unread).toBe(MAX_NOTIFICATIONS);
  });

  it('counts the entries added since the popover was last opened', () => {
    const store = useNotificationStore.getState();
    store.record(entry({ id: 1 }));
    store.record(entry({ id: 2 }));
    expect(useNotificationStore.getState().unread).toBe(2);
    store.setOpen(true);
    expect(useNotificationStore.getState().unread).toBe(0);
    // Seen as it arrives while open.
    store.record(entry({ id: 3 }));
    expect(useNotificationStore.getState().unread).toBe(0);
    store.setOpen(false);
    store.record(entry({ id: 4 }));
    expect(useNotificationStore.getState().unread).toBe(1);
    store.clear();
    expect(useNotificationStore.getState()).toMatchObject({ entries: [], unread: 0 });
  });
});

describe('notification feed', () => {
  const initialTabs = useTabsStore.getState();
  let stop: () => void;

  beforeEach(() => {
    useNotificationStore.setState({ entries: [], unread: 0, open: false });
    useToastStore.setState({ toasts: [] });
    stop = startNotificationFeed();
  });

  afterEach(() => {
    stop();
    useTabsStore.setState({ tabs: initialTabs.tabs, activeTabId: initialTabs.activeTabId });
  });

  it('turns every toast into an entry that outlives its dismissal', () => {
    const retry = { label: 'Retry', onClick: () => undefined };
    const id = toast({ variant: 'error', title: 'Export failed', action: retry });
    toast({ variant: 'success', title: 'Copied' });
    useToastStore.getState().dismiss(id);
    const { entries } = useNotificationStore.getState();
    expect(entries.map((e) => [e.title, e.tone])).toEqual([
      ['Copied', 'success'],
      ['Export failed', 'error'],
    ]);
    expect(entries[1]?.action).toBe(retry);
  });

  it('ties a toast to the connection of the active tab', () => {
    const [first] = initialTabs.tabs;
    if (!first) throw new Error('no initial tab');
    useTabsStore.setState({ tabs: [{ ...first, connectionId: 'c3' }], activeTabId: first.id });
    toast({ title: 'Committed' });
    expect(useNotificationStore.getState().entries[0]?.connectionId).toBe('c3');
  });

  it('follows a toast changed while on screen', () => {
    const id = toast({ title: 'Exporting…' });
    useToastStore.getState().update(id, { title: 'Export done', variant: 'success' });
    expect(useNotificationStore.getState().entries).toMatchObject([
      { id, title: 'Export done', tone: 'success' },
    ]);
  });
});

describe('click target', () => {
  const tabs = {
    tabs: [
      { id: 'a', connectionId: 'c1' },
      { id: 'b', connectionId: 'c2' },
      { id: 'w', connectionId: null },
    ],
    activeTabId: 'a',
  };

  it('activates a tab of another connection, and does nothing otherwise', () => {
    expect(notificationTarget(entry({ connectionId: 'c2' }), tabs)).toBe('b');
    expect(notificationTarget(entry({ connectionId: 'c1' }), tabs)).toBeNull();
    expect(notificationTarget(entry({ connectionId: null }), tabs)).toBeNull();
    // Its connection has no tab any more.
    expect(notificationTarget(entry({ connectionId: 'c9' }), tabs)).toBeNull();
  });
});
