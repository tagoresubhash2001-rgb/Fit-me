import React, { useState } from 'react';
import { track } from '../../lib/track';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, CheckCheck, MessageSquare, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, IconButton, Sheet, cn } from '../../components/ui';
import { localized } from '../../domain/appConfig';
import { clearInbox, markAllRead, markRead, removeInboxItem, useInbox, type InboxItem } from '../../data/inbox';
import { useSession } from '../../data/session';
import { useFormat } from '../../lib/hooks';

function categoryRoute(category?: string): string | null {
  switch (category) {
    case 'water':
      return '/water';
    case 'breakfast':
    case 'lunch':
    case 'dinner':
    case 'snacks':
    case 'food':
      return '/food';
    case 'sleep':
      return '/health/sleep';
    case 'weighIn':
      return '/health/weight';
    case 'walk':
    case 'steps':
      return '/health/steps';
    case 'workout':
      return '/workouts';
    case 'yoga':
      return '/yoga';
    case 'glucose':
      return '/glucose';
    case 'medication':
      return '/medicines';
    case 'planner':
      return '/planner';
    default:
      return null;
  }
}

function localDayIso(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Header bell: persistent notification centre.
 * Shows live unread count badge, preserves unread/read state when opened (never auto-deleting or erasing unread state
 * until marked read or explicitly removed), groups notifications by date, and navigates to related features on click.
 */
export function InboxButton() {
  const { t, i18n } = useTranslation();
  const { date, dateTime } = useFormat();
  const navigate = useNavigate();
  const uid = useSession((s) => s.user?.uid);
  const items = useInbox();
  const [open, setOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const unread = items.filter((i) => !i.readAt).length;
  if (!uid) return null;
  const close = () => {
    setOpen(false);
    setConfirmClear(false);
  };

  const nowMs = Date.now();
  const todayKey = localDayIso(nowMs);
  const yesterdayKey = localDayIso(nowMs - 86_400_000);
  const groupLabel = (ms: number | null) => {
    if (!ms) return t('common.today');
    const k = localDayIso(ms);
    if (k === todayKey) return t('common.today');
    if (k === yesterdayKey) return t('common.yesterday');
    return date(k, { day: 'numeric', month: 'short' });
  };

  const grouped: Array<{ label: string; rows: InboxItem[] }> = [];
  for (const item of items) {
    const label = groupLabel(item.shownAt ?? item.createdAt);
    const prev = grouped[grouped.length - 1];
    if (prev && prev.label === label) prev.rows.push(item);
    else grouped.push({ label, rows: [item] });
  }

  const openItem = (item: InboxItem) => {
    if (!item.readAt) void markRead(uid, item.id).catch(() => undefined);
    const dest = categoryRoute(item.category);
    if (dest) {
      close();
      navigate(dest);
    }
  };

  return (
    <>
      <button
        type="button"
        id="inbox-button"
        onClick={() => {
          setOpen(true);
          track('notification_opened', { kind: 'list' });
        }}
        aria-label={unread ? t('inbox.titleUnread', { count: unread }) : t('inbox.title')}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
      >
        <Bell className="h-5 w-5" strokeWidth={1.75} />
        {unread > 0 && (
          <span
            id="inbox-unread"
            className="absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold leading-none text-on-primary ring-2 ring-surface tabular-nums"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <Sheet
        open={open}
        onClose={close}
        closeLabel={t('common.close')}
        title={t('inbox.title')}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              id="inbox-settings"
              variant="secondary"
              size="sm"
              onClick={() => {
                close();
                navigate('/settings#reminders');
              }}
            >
              {t('inbox.settings')}
            </Button>
            {items.length > 0 &&
              (confirmClear ? (
                <Button id="inbox-clear-confirm" variant="destructive" size="sm" onClick={() => void clearInbox(uid, items).then(() => setConfirmClear(false)).catch(() => undefined)}>
                  {t('inbox.clearConfirm', { count: items.length })}
                </Button>
              ) : (
                <Button id="inbox-clear" variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
                  {t('inbox.clear')}
                </Button>
              ))}
          </div>
        }
      >
        {items.length === 0 ? (
          <div id="inbox-empty">
            <EmptyState title={t('inbox.empty')} description={t('inbox.emptyBody')} />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {unread > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-small font-medium text-primary-text" id="inbox-unread-summary">
                  {t('inbox.titleUnread', { count: unread })}
                </span>
                <Button
                  id="inbox-mark-all-read"
                  variant="secondary"
                  size="sm"
                  icon={<CheckCheck className="h-4 w-4" strokeWidth={1.75} />}
                  onClick={() => void markAllRead(uid, items).catch(() => undefined)}
                >
                  {t('inbox.markAllRead')}
                </Button>
              </div>
            )}
            <div className="flex flex-col gap-4" id="inbox-list">
              {grouped.map((grp) => (
                <section key={grp.label} className="flex flex-col">
                  <h3 className="mb-1 text-caption font-semibold text-muted">{grp.label}</h3>
                  <ul className="flex flex-col divide-y divide-line">
                    {grp.rows.map((i) => {
                      const Icon = i.kind === 'local' ? BellRing : MessageSquare;
                      const isUnread = !i.readAt;
                      const dest = categoryRoute(i.category);
                      return (
                        <li
                          key={i.id}
                          data-unread={isUnread ? 'true' : 'false'}
                          className={cn('flex items-start gap-3 rounded-input px-2 py-3 transition-colors', isUnread && 'bg-primary-subtle/50')}
                        >
                          <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', isUnread ? 'text-primary-text' : 'text-muted')} strokeWidth={1.75} aria-hidden />
                          <button
                            type="button"
                            onClick={() => openItem(i)}
                            className="min-w-0 flex-1 text-start focus-visible:outline-2 focus-visible:outline-primary"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-caption text-muted">{i.kind === 'local' ? t('inbox.kindReminder') : t('inbox.kindMessage')}</span>
                              {isUnread && <Badge tone="primary">{t('inbox.unreadBadge')}</Badge>}
                            </div>
                            <p className={cn('text-body text-ink', isUnread ? 'font-bold' : 'font-semibold')}>
                              {localized(i.title, i18n.language) ?? t('inbox.title')}
                            </p>
                            <p className="whitespace-pre-wrap text-small text-ink">{localized(i.body, i18n.language)}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2">
                              {i.createdAt && <span className="text-caption text-muted">{dateTime(i.shownAt ?? i.createdAt)}</span>}
                              {dest && <span className="text-caption font-semibold text-primary-text">{t('common.seeAll')}</span>}
                            </div>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            {isUnread && (
                              <IconButton
                                label={t('inbox.markRead')}
                                onClick={() => void markRead(uid, i.id).catch(() => undefined)}
                              >
                                <CheckCheck className="h-4 w-4 text-primary-text" strokeWidth={1.75} />
                              </IconButton>
                            )}
                            <IconButton label={t('inbox.delete')} onClick={() => void removeInboxItem(uid, i.id).catch(() => undefined)}>
                              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                            </IconButton>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
