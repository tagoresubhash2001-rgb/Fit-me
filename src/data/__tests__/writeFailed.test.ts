import { describe, it, expect, vi } from 'vitest';
import { writeFailed } from '../records';
import { useToast } from '../../components/ui/Toast';

describe('writeFailed (audit D3: failed saves are shown, not lost silently)', () => {
  it('shows an error toast when the server rejects a write', async () => {
    useToast.setState({ toasts: [] } as never);
    writeFailed('food')(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }));
    await vi.waitFor(() => expect(useToast.getState().toasts.length).toBe(1));
    const t = useToast.getState().toasts[0] as { message: string; tone: string };
    expect(t.tone).toBe('error');
    expect(t.message).not.toMatch(/permission/i);
  });
});
