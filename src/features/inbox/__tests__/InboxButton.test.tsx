import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { initI18n } from '../../../lib/i18n';
import { useSession } from '../../../data/session';
import type { InboxItem } from '../../../data/inbox';

const navigateMock = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

const markReadMock = vi.fn(async (_uid: string, _id: string) => undefined);
const markAllReadMock = vi.fn(async (_uid: string, _items: InboxItem[]) => undefined);
const removeInboxItemMock = vi.fn(async (_uid: string, _id: string) => undefined);
const clearInboxMock = vi.fn(async (_uid: string, _items: InboxItem[]) => undefined);
let mockItems: InboxItem[] = [];

vi.mock('../../../data/inbox', () => ({
  useInbox: () => mockItems,
  markRead: (uid: string, id: string) => markReadMock(uid, id),
  markAllRead: (uid: string, items: InboxItem[]) => markAllReadMock(uid, items),
  removeInboxItem: (uid: string, id: string) => removeInboxItemMock(uid, id),
  clearInbox: (uid: string, items: InboxItem[]) => clearInboxMock(uid, items),
}));
vi.mock('../../../lib/track', () => ({ track: vi.fn() }));

const { InboxButton } = await import('../InboxButton');

describe('Persistent Notification Center', () => {
  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    navigateMock.mockReset();
    markReadMock.mockClear();
    markAllReadMock.mockClear();
    removeInboxItemMock.mockClear();
    clearInboxMock.mockClear();
    useSession.setState({ user: { uid: 'u1' } as never } as never);
    const now = Date.now();
    mockItems = [
      { id: 'n1', kind: 'local', category: 'water', title: { en: 'Drink water' }, body: { en: 'Have a glass' }, createdAt: now - 1000, readAt: null },
      { id: 'n2', kind: 'admin', title: { en: 'Welcome' }, body: { en: 'All features free' }, createdAt: now - 86_400_000, readAt: null },
    ];
  });

  it('shows unread count badge and preserves unread state on open until explicitly marked read', () => {
    render(
      <MemoryRouter>
        <InboxButton />
      </MemoryRouter>,
    );
    expect(document.getElementById('inbox-unread')?.textContent).toBe('2');

    fireEvent.click(document.getElementById('inbox-button')!);
    expect(markAllReadMock).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-unread="true"]')).toHaveLength(2);
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByText('Yesterday')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Drink water'));
    expect(markReadMock).toHaveBeenCalledWith('u1', 'n1');
    expect(navigateMock).toHaveBeenCalledWith('/water');
    expect(removeInboxItemMock).not.toHaveBeenCalled();
  });

  it('supports Mark all as read without deleting persistent history', () => {
    render(
      <MemoryRouter>
        <InboxButton />
      </MemoryRouter>,
    );
    fireEvent.click(document.getElementById('inbox-button')!);
    fireEvent.click(document.getElementById('inbox-mark-all-read')!);
    expect(markAllReadMock).toHaveBeenCalledWith('u1', mockItems);
    expect(clearInboxMock).not.toHaveBeenCalled();
  });
});
