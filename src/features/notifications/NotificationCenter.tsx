import { Popover } from 'radix-ui';
import { useRef, type KeyboardEvent } from 'react';

import { useTabsStore } from '../../app/tabs/tabsStore';
import { useT } from '../../i18n/useT';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Tooltip } from '../../ui/Tooltip';
import { useNow } from '../../ui/useNow';
import statusStyles from '../statusbar/StatusBar.module.css';
import styles from './NotificationCenter.module.css';
import { NotificationRow } from './NotificationRow';
import { notificationTarget, useNotificationStore } from './notificationStore';

const ENTRY = '[data-notification-entry]';

/**
 * Status bar button and popover listing the session's last notifications (every toast,
 * dismissed or not), newest first, with an unread count since the popover was last opened.
 * Ported from yaggui's Activity center.
 */
export function NotificationCenter() {
  const t = useT();
  const now = useNow();
  const entries = useNotificationStore((state) => state.entries);
  const unread = useNotificationStore((state) => state.unread);
  const open = useNotificationStore((state) => state.open);
  const setOpen = useNotificationStore((state) => state.setOpen);
  const tabs = useTabsStore((state) => state.tabs);
  const activeTabId = useTabsStore((state) => state.activeTabId);
  const listRef = useRef<HTMLUListElement>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>(ENTRY) ?? [])];
    if (buttons.length === 0) return;
    const index = buttons.findIndex((button) => button === document.activeElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = index < 0 ? 0 : Math.min(index + 1, buttons.length - 1);
    else if (event.key === 'ArrowUp') next = index < 0 ? 0 : Math.max(index - 1, 0);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = buttons.length - 1;
    if (next === null) return;
    event.preventDefault();
    buttons[next]?.focus();
  };

  const label =
    unread > 0 ? t('notifications.unread', { count: unread }) : t('notifications.title');

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Tooltip content={t('notifications.title')} side="top">
        <Popover.Trigger asChild>
          <button
            type="button"
            className={statusStyles.notificationsToggle}
            aria-label={label}
            data-testid="notifications-toggle"
          >
            <Icon name="bell" />
            {unread > 0 && (
              <span className={statusStyles.unreadBadge} aria-hidden="true">
                {unread}
              </span>
            )}
          </button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          className={styles.popover}
          side="top"
          align="end"
          sideOffset={4}
          aria-labelledby="notifications-title"
          onOpenAutoFocus={(event) => {
            const first = listRef.current?.querySelector<HTMLButtonElement>(ENTRY);
            if (first) {
              event.preventDefault();
              first.focus();
            }
          }}
        >
          <div className={styles.header}>
            <h2 id="notifications-title" className={styles.title}>
              {t('notifications.title')}
            </h2>
            {entries.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  useNotificationStore.getState().clear();
                }}
              >
                {t('notifications.clear')}
              </Button>
            )}
          </div>
          {entries.length === 0 ? (
            <p className={styles.empty}>
              <strong>{t('notifications.empty')}</strong>
              {t('notifications.emptyHint')}
            </p>
          ) : (
            <ul
              ref={listRef}
              className={styles.list}
              aria-label={t('notifications.list')}
              onKeyDown={onKeyDown}
            >
              {entries.map((entry) => {
                const tabId = notificationTarget(entry, { tabs, activeTabId });
                return (
                  <NotificationRow
                    key={entry.id}
                    entry={entry}
                    goesToTab={tabId !== null}
                    now={now}
                    onOpen={() => {
                      if (tabId === null) return;
                      setOpen(false);
                      useTabsStore.getState().activate(tabId);
                    }}
                    onAction={() => {
                      setOpen(false);
                      entry.action?.onClick();
                    }}
                  />
                );
              })}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
