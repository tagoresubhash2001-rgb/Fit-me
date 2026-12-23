import React, { useState } from 'react';
import { track } from '../../lib/track';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, MessageSquare, Trash2 } from 'lucide-react';
import { Button, EmptyState, IconButton, Sheet } from '../../components/ui';
import { localized } from '../../domain/appConfig';
import { clearInbox, markAllRead, removeInboxItem, useInbox } from '../../data/inbox';
import { useSession } from '../../data/session';
import { useFormat } from '../../lib/hooks';

/**
 * Header bell: the notification centre. It is always there, so a person can find a reminder or a message again after
 * the phone's own notification is gone. It lists messages from FitMe (admin notices, support replies) and the
 * reminders this device really showed. Opening it marks everything as read; nothing is deleted unless the person asks.
 */
export function InboxButton() {
  const { t, i18n } = useTranslation();
  const { dateTime } = useFormat();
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
  return (
    <>
      <button
        type="button"
        id="inbox-button"
        onClick={() => {
          setOpen(true);
          track('notification_opened', { kind: 'list' });
          void markAllRead(uid, items).catch(() => undefined);
        }}
        aria-label={unread ? t('inbox.titleUnread', { count: unread }) : t('inbox.title')}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink"
      >
        <Bell className="h-5 w-5" strokeWidth={1.75} />
        {unread > 0 && <span id="inbox-unread" className="absolute end-2 top-2 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-surface" aria-hidden />}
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
            <EmptyState title={t("inbox.empty")} description={t("inbox.emptyBody")} />
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-line" id="inbox-list">
            {items.map((i) => {
              const Icon = i.kind === 'local' ? BellRing : MessageSquare;
              return (
                <li key={i.id} className="flex items-start gap-3 py-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-caption text-muted">{i.kind === 'local' ? t('inbox.kindReminder') : t('inbox.kindMessage')}</p>
                    <p className="text-body font-semibold text-ink">{localized(i.title, i18n.language) ?? t('inbox.title')}</p>
                    <p className="whitespace-pre-wrap text-small text-ink">{localized(i.body, i18n.language)}</p>
                    {i.createdAt && <p className="text-caption text-muted">{dateTime(i.shownAt ?? i.createdAt)}</p>}
                  </div>
                  <IconButton label={t('inbox.delete')} onClick={() => void removeInboxItem(uid, i.id).catch(() => undefined)}>
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>
    </>
  );
}
