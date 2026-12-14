import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getToken, login, setToken } from './api';

describe('API authentication', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it('clears a stale token before signing in again', async () => {
    setToken('stale-token');
    const fetchMock = vi.mocked(fetch);
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Token invalide ou expiré.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            token: 'fresh-token',
            user: {
              id: 2,
              nom: 'Ben Ali',
              prenom: 'Sarah',
              email: 'sarah.benali@edutek.example',
              role: 'ROLE_ETUDIANT',
              actif: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await login('sarah.benali@edutek.example', 'etudiant2026');

    const logoutHeaders = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    const loginHeaders = new Headers(fetchMock.mock.calls[1]?.[1]?.headers);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(logoutHeaders.get('Authorization')).toBe('Bearer stale-token');
    expect(loginHeaders.has('Authorization')).toBe(false);
    expect(getToken()).toBe('fresh-token');
  });
});
