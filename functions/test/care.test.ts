import { describe, expect, it } from 'vitest';
import { registerCareActions } from '../src/admin/care';
import { canOpen } from '../src/lib/adminRoles';

describe('care team actions', () => {
  const sections: Record<string, string> = {};
  registerCareActions((name, section) => {
    sections[name] = section;
  });
  it('client data actions are only in the clients section (care roles only)', () => {
    for (const a of ['care.clients', 'care.client', 'care.notes', 'care.addNote', 'care.noteDone']) {
      expect(sections[a]).toBe('clients');
      for (const r of ['superAdmin', 'admin', 'finance', 'content', 'support', 'moderator'] as const) expect(canOpen(r, 'clients')).toBe(false);
      expect(canOpen('nutritionist', 'clients')).toBe(true);
      expect(canOpen('coach', 'clients')).toBe(true);
    }
  });
  it('assignment is for admins (users section); care staff cannot assign themselves', () => {
    expect(sections['care.assign']).toBe('users');
    expect(canOpen('nutritionist', 'users')).toBe(false);
    expect(canOpen('coach', 'users')).toBe(false);
    expect(canOpen('admin', 'users')).toBe(true);
  });
  it('the access log is in the audit section, which care staff cannot open', () => {
    expect(sections['care.accessLog']).toBe('logs');
    expect(canOpen('nutritionist', 'logs')).toBe(false);
    expect(canOpen('superAdmin', 'logs')).toBe(true);
  });
});
