import { useI18nStore } from '../../i18n/i18n';
import { formatRelativeTime } from '../../i18n/relativeTime';
import { useT } from '../../i18n/useT';
import { Button } from '../../ui/Button';
import { Icon, type IconName } from '../../ui/Icon';
import type { ToastVariant } from '../../ui/toastStore';
import styles from './NotificationCenter.module.css';
import type { NotificationEntry } from './notificationStore';

const ICONS: Record<ToastVariant, IconName> = {
  info: 'info',
  success: 'check',
  warning: 'warning',
  error: 'error',
};

interface NotificationRowProps {
  entry: NotificationEntry;
  /** Whether clicking it goes to a tab of its connection. */
  goesToTab: boolean;
  now: number;
  onOpen: () => void;
  onAction: () => void;
}

/** One notification: tone, message, connection and time. */
export function NotificationRow({ entry, goesToTab, now, onOpen, onAction }: NotificationRowProps) {
  const t = useT();
  const locale = useI18nStore((state) => state.locale);
  const when = formatRelativeTime(entry.at / 1000, now, locale);
  const hint =
    goesToTab && entry.connectionName !== null
      ? t('notifications.openTab', { connection: entry.connectionName })
      : undefined;
  const full = entry.description ? `${entry.title}\n${entry.description}` : entry.title;

  return (
    <li className={styles.row} data-tone={entry.tone}>
      <button
        type="button"
        className={styles.entry}
        data-notification-entry=""
        data-target={goesToTab ? 'tab' : 'none'}
        title={hint ? `${full}\n\n${hint}` : full}
        onClick={onOpen}
      >
        <Icon name={ICONS[entry.tone]} className={styles.icon} />
        <span className={styles.srOnly}>{t(`notifications.tone.${entry.tone}`)}</span>
        <span className={styles.text}>
          <span className={styles.message}>{entry.title}</span>
          {entry.description && <span className={styles.description}>{entry.description}</span>}
          <span className={styles.meta}>
            {entry.connectionName === null ? when : `${entry.connectionName} · ${when}`}
          </span>
        </span>
      </button>
      {entry.action && (
        <Button size="sm" variant="ghost" className={styles.action} onClick={onAction}>
          {entry.action.label}
        </Button>
      )}
    </li>
  );
}
