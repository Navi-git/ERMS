/**
 * Resolve the WebSocket base URL (ws:// or wss://) for Channels endpoints.
 * Handles explicit VITE_WS_URL, absolute VITE_API_URL, relative VITE_API_URL
 * (e.g. "/api/v1" behind Nginx), and local dev fallback.
 */
export function getWebSocketBaseUrl() {
  const wsEnv = import.meta.env.VITE_WS_URL;
  if (wsEnv) {
    return wsEnv.replace(/\/+$/, '');
  }

  const apiEnv = import.meta.env.VITE_API_URL;
  if (apiEnv && /^https?:\/\//i.test(apiEnv)) {
    return apiEnv.replace(/^http/i, 'ws').replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (apiEnv) {
    // Relative API URL (e.g. /api/v1): connect to the same origin/port serving the app
    return `${protocol}//${window.location.host}`;
  }

  const host = window.location.hostname || 'localhost';
  return `${protocol}//${host}:8000`;
}
