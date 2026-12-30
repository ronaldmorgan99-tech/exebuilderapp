import { useCallback, useEffect, useRef, useState } from 'react';

export interface GitHubAuthRepo {
  id: number;
  name: string;
  owner: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
}

export interface GitHubAuthState {
  loading: boolean;
  configured: boolean;
  connected: boolean;
  login: string | null;
  avatarUrl: string | null;
  scope: string | null;
  callbackUrl: string;
  connecting: boolean;
  error: string | null;
  repos: GitHubAuthRepo[];
  loadingRepos: boolean;
}

const AUTH_CHANGED_EVENT = 'ueb:github-auth-changed';

export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export function useGitHubAuth() {
  const [state, setState] = useState<GitHubAuthState>({
    loading: true,
    configured: false,
    connected: false,
    login: null,
    avatarUrl: null,
    scope: null,
    callbackUrl: typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback',
    connecting: false,
    error: null,
    repos: [],
    loadingRepos: false
  });

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadRepos = useCallback(async () => {
    setState((prev) => ({ ...prev, loadingRepos: true }));
    try {
      const res = await fetch('/api/github/repos', { credentials: 'include' });
      if (!res.ok) {
        setState((prev) => ({ ...prev, repos: [], loadingRepos: false }));
        return;
      }
      const data = (await res.json()) as { success?: boolean; repos?: GitHubAuthRepo[] };
      setState((prev) => ({
        ...prev,
        repos: data.success && Array.isArray(data.repos) ? data.repos : [],
        loadingRepos: false
      }));
    } catch {
      setState((prev) => ({ ...prev, loadingRepos: false }));
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (!res.ok) {
        setState((prev) => ({ ...prev, loading: false }));
        return;
      }
      const data = (await res.json()) as {
        configured?: boolean;
        connected?: boolean;
        login?: string | null;
        avatarUrl?: string | null;
        scope?: string | null;
        callbackUrl?: string;
      };
      const isConnected = Boolean(data.connected);
      setState((prev) => ({
        ...prev,
        loading: false,
        configured: Boolean(data.configured),
        connected: isConnected,
        login: data.login ?? null,
        avatarUrl: data.avatarUrl ?? null,
        scope: data.scope ?? null,
        callbackUrl: `${window.location.origin}/auth/callback`
      }));
      if (isConnected) {
        void loadRepos();
      } else {
        setState((prev) => (prev.repos.length ? { ...prev, repos: [] } : prev));
      }
    } catch {
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, [loadRepos]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onAuthChanged = () => {
      void refresh();
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, [refresh]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setState((prev) => ({ ...prev, connecting: false, error: null }));
        window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setState((prev) => ({
          ...prev,
          connecting: false,
          error: typeof event.data.error === 'string' ? event.data.error : 'GitHub sign-in failed'
        }));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [stopPolling]);

  const connect = useCallback(async () => {
    setState((prev) => ({ ...prev, connecting: true, error: null }));
    try {
      const res = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string; configured?: boolean };
      if (!res.ok || !data.url) {
        setState((prev) => ({
          ...prev,
          connecting: false,
          configured: data.configured === false ? false : prev.configured,
          error: data.error || 'GitHub OAuth is not configured yet.'
        }));
        return;
      }

      const popup = window.open(data.url, 'oauth_popup', 'width=600,height=700');
      if (!popup) {
        setState((prev) => ({
          ...prev,
          connecting: false,
          error: 'Popup was blocked. Please allow popups for this site and try again.'
        }));
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setState((prev) => ({ ...prev, connecting: false }));
        try {
          const statusRes = await fetch('/api/auth/status', { credentials: 'include' });
          if (statusRes.ok) {
            const statusJson = (await statusRes.json()) as { connected?: boolean };
            if (statusJson.connected) {
              window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
            }
          }
        } catch {
          // Ignore transient status polling failures when user closes popup
        }
      }, 500);
    } catch (err) {
      setState((prev) => ({
        ...prev,
        connecting: false,
        error: err instanceof Error ? err.message : 'Unable to start GitHub sign-in'
      }));
    }
  }, [stopPolling]);

  const disconnect = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include'
      });
    } catch {
      // Clear local state regardless
    }
    setState((prev) => ({
      ...prev,
      connected: false,
      login: null,
      avatarUrl: null,
      scope: null,
      repos: [],
      error: null
    }));
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }, []);

  return {
    ...state,
    connect,
    disconnect,
    refresh,
    loadRepos
  };
}
