// Dependency-free live client for static GitHub Pages projects.
// The backend owns game state; this client receives snapshots and updates.
// No HTTP polling while WebSocket is connected; fallback applies only offline.
export function createLiveClient(options) {
  const {
    game, wsBaseUrl, httpBaseUrl, onUpdate = () => {},
    onStatus = () => {}, reconnectMaxMs = 15000,
    fallbackIntervalMs = 3000,
  } = options;
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(game || "")) {
    throw new Error("Invalid game identifier");
  }
  const route = "/games/" + encodeURIComponent(game);
  let ws, stopped = true, retryTimer, pollTimer, retryMs = 1000;
  let generation = 0, lastVersion = -1;
  let pollBusy = false;
  const status = (state) => onStatus(state);

  function apply(snapshot) {
    if (!snapshot || !Number.isSafeInteger(snapshot.version)
        || snapshot.version <= lastVersion) return;
    if (!snapshot.state || typeof snapshot.state !== "object"
        || Array.isArray(snapshot.state)) return;
    lastVersion = snapshot.version;
    onUpdate(snapshot.state, snapshot.version);
  }

  async function fetchSnapshot() {
    if (stopped || pollBusy || !httpBaseUrl) return;
    pollBusy = true;
    try {
      const response = await fetch(httpBaseUrl.replace(/\/$/, "") + route + "/config", {
        cache: "no-store", signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      apply(await response.json());
    } catch (error) {
      status("offline");
    } finally {
      pollBusy = false;
    }
  }

  function scheduleRetry() {
    if (stopped) return;
    clearTimeout(retryTimer);
    const delay = retryMs;
    retryMs = Math.min(retryMs * 2, reconnectMaxMs);
    retryTimer = setTimeout(connect, delay);
  }

  function connect() {
    if (stopped || !wsBaseUrl) return;
    if (ws && (ws.readyState === WebSocket.CONNECTING
       || ws.readyState === WebSocket.OPEN)) return;
    const token = ++generation;
    status("connecting");
    try {
      ws = new WebSocket(wsBaseUrl.replace(/\/$/, "") + route + "/ws");
      const current = ws;
      current.onopen = () => {
        if (stopped || token !== generation) return;
        retryMs = 1000;
        status("connected");
      };
      current.onmessage = ({ data }) => {
        if (data === "pong") return;
        try {
          const packet = JSON.parse(data);
          if (packet.type === "config") apply(packet.snapshot);
        } catch { status("invalid-packet"); }
      };
      current.onerror = () => { /* onclose initiates reconnect */ };
      current.onclose = () => {
        if (stopped || token !== generation) return;
        status("reconnecting");
        void fetchSnapshot();
        scheduleRetry();
      };
    } catch {
      status("reconnecting");
      scheduleRetry();
    }
  }

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      connect();
      // HTTP rescue only when the socket is not open.
      pollTimer = setInterval(() => {
        if (!ws || ws.readyState !== WebSocket.OPEN) void fetchSnapshot();
      }, fallbackIntervalMs);
    },
    stop() {
      stopped = true;
      generation++;
      clearInterval(pollTimer);
      clearTimeout(retryTimer);
      if (ws) ws.close();
      ws = undefined;
      status("stopped");
    },
    refresh() { return fetchSnapshot(); },
    getVersion() { return lastVersion; },
  };
}
