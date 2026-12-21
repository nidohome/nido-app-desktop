import { t } from '@nido/ui/lang';
/**
 * Client für den python-matter-server (https://github.com/home-assistant-libs/python-matter-server),
 * den Standard-Matter-Controller aus dem Home-Assistant-Umfeld. Er spricht JSON über WebSocket
 * (Standard: ws://<host>:5580/ws):
 *
 *   App → Server:  { message_id, command, args }
 *   Server → App:  { message_id, result }  bzw.  { message_id, error_code, details }
 *   Beim Verbinden schickt der Server zuerst einmal seine ServerInfo (ohne message_id).
 *
 * WebSocket gibt es nativ im Browser, in Electron und im Android-WebView, es braucht keine Brücke.
 */

export interface MatterServerInfo {
  fabric_id: number;
  compressed_fabric_id: number;
  schema_version: number;
  min_supported_schema_version: number;
  sdk_version: string;
  wifi_credentials_set: boolean;
  thread_credentials_set: boolean;
  bluetooth_enabled: boolean;
}

/** Attribute eines Nodes, Schlüssel ist der Pfad „endpoint/cluster/attribute“, z. B. "1/6/0" = OnOff */
export type MatterAttributes = Record<string, unknown>;

export interface MatterNode {
  node_id: number;
  available: boolean;
  is_bridge?: boolean;
  attributes: MatterAttributes;
}

export class MatterServerError extends Error {
  constructor(
    message: string,
    public readonly code?: number
  ) {
    super(message);
    this.name = 'MatterServerError';
  }
}

/** Ereignisse nach `start_listening`, z. B. { event: 'attribute_updated', data: [nodeId, '1/6/0', true] } */
export interface MatterServerEvent {
  event: 'node_added' | 'node_updated' | 'node_removed' | 'attribute_updated' | 'server_shutdown' | string;
  data: unknown;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const CONNECT_TIMEOUT_MS = 6000;

class MatterServerConnection {
  private ws: WebSocket | null = null;
  private ready: Promise<MatterServerInfo> | null = null;
  private pending = new Map<string, Pending>();
  private nextId = 1;
  private eventListeners = new Set<(ev: MatterServerEvent) => void>();
  private closeListeners = new Set<(reason: string) => void>();
  info: MatterServerInfo | null = null;

  constructor(private readonly url: string) {}

  connect(): Promise<MatterServerInfo> {
    if (this.ready) return this.ready;
    this.ready = new Promise<MatterServerInfo>((resolve, reject) => {
      let settled = false;
      const fail = (msg: string) => {
        if (settled) return;
        settled = true;
        this.reset(msg);
        reject(new MatterServerError(msg));
      };
      const timer = setTimeout(() => fail(t('Matter-Server unter {0} antwortet nicht', this.url)), CONNECT_TIMEOUT_MS);

      let ws: WebSocket;
      try {
        ws = new WebSocket(this.url);
      } catch {
        clearTimeout(timer);
        fail(t('Ungültige Matter-Server-Adresse: {0}', this.url));
        return;
      }
      this.ws = ws;

      ws.onmessage = (ev) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        // Erste Nachricht ohne message_id = ServerInfo
        if (!settled && msg.message_id === undefined && 'schema_version' in msg) {
          settled = true;
          clearTimeout(timer);
          this.info = msg as unknown as MatterServerInfo;
          resolve(this.info);
          return;
        }
        this.handleMessage(msg);
      };
      ws.onerror = () => {
        clearTimeout(timer);
        fail(t('Matter-Server unter {0} nicht erreichbar', this.url));
      };
      ws.onclose = () => {
        clearTimeout(timer);
        if (!settled) fail(t('Matter-Server unter {0} hat die Verbindung geschlossen', this.url));
        else this.reset(t('Verbindung zum Matter-Server getrennt'));
      };
    });
    return this.ready;
  }

  private handleMessage(msg: Record<string, unknown>) {
    // Ereignisse (nach start_listening) haben kein message_id, sondern ein Feld „event“
    if (typeof msg.event === 'string') {
      const ev = { event: msg.event, data: msg.data } as MatterServerEvent;
      applyEventToCache(this.url, ev);
      for (const cb of this.eventListeners) cb(ev);
      return;
    }
    const id = msg.message_id;
    if (typeof id !== 'string') return;
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    clearTimeout(p.timer);
    if ('error_code' in msg) {
      const details = typeof msg.details === 'string' && msg.details ? msg.details : t('Fehlercode {0}', String(msg.error_code));
      p.reject(new MatterServerError(details, Number(msg.error_code)));
    } else {
      p.resolve(msg.result);
    }
  }

  private reset(reason: string) {
    const wasActive = this.ws !== null;
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new MatterServerError(reason));
    }
    this.pending.clear();
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
      try {
        this.ws.close();
      } catch {}
    }
    this.ws = null;
    this.ready = null;
    this.info = null;
    connections.delete(this.url);
    if (wasActive) for (const cb of this.closeListeners) cb(reason);
    this.eventListeners.clear();
    this.closeListeners.clear();
  }

  /** Ereignisse abonnieren; gibt eine Abmeldefunktion zurück */
  onEvent(cb: (ev: MatterServerEvent) => void): () => void {
    this.eventListeners.add(cb);
    return () => this.eventListeners.delete(cb);
  }

  /** Wird einmal aufgerufen, wenn die Verbindung abbricht (danach ist diese Verbindung verbraucht) */
  onClose(cb: (reason: string) => void): () => void {
    this.closeListeners.add(cb);
    return () => this.closeListeners.delete(cb);
  }

  async send<T>(command: string, args: Record<string, unknown> = {}, timeoutMs = 15000): Promise<T> {
    await this.connect();
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) throw new MatterServerError(t('Keine Verbindung zum Matter-Server'));
    const messageId = String(this.nextId++);
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(messageId);
        reject(new MatterServerError(t('Zeitüberschreitung bei „{0}“', command)));
      }, timeoutMs);
      this.pending.set(messageId, { resolve: resolve as (v: unknown) => void, reject, timer });
      ws.send(JSON.stringify({ message_id: messageId, command, args }));
    });
  }
}

// Eine Verbindung pro Server-URL, wird bei Bedarf neu aufgebaut
const connections = new Map<string, MatterServerConnection>();

export function normalizeMatterServerUrl(raw: string): string {
  return raw.trim();
}

export function isWebSocketUrl(raw: string): boolean {
  return /^wss?:\/\//i.test(raw.trim());
}

export function getMatterServer(rawUrl: string): MatterServerConnection {
  const url = normalizeMatterServerUrl(rawUrl);
  let conn = connections.get(url);
  if (!conn) {
    conn = new MatterServerConnection(url);
    connections.set(url, conn);
  }
  return conn;
}

// ---- Node-Attribute auswerten -------------------------------------------------

export const CLUSTER = {
  BASIC_INFORMATION: 40,
  ON_OFF: 6,
  LEVEL_CONTROL: 8,
  DOOR_LOCK: 257,
  WINDOW_COVERING: 258,
  THERMOSTAT: 513,
  COLOR_CONTROL: 768
} as const;

/** Kleinster Endpoint (> 0, sonst 0), der den Cluster hat */
export function findEndpoint(attributes: MatterAttributes, clusterId: number): number | null {
  let best: number | null = null;
  for (const key of Object.keys(attributes)) {
    const [ep, cl] = key.split('/').map((n) => Number(n));
    if (cl !== clusterId || Number.isNaN(ep)) continue;
    if (best === null || (ep > 0 && (best === 0 || ep < best))) best = ep;
  }
  return best;
}

export function readAttribute<T = unknown>(
  attributes: MatterAttributes,
  clusterId: number,
  attributeId: number,
  endpoint?: number
): T | undefined {
  const ep = endpoint ?? findEndpoint(attributes, clusterId);
  if (ep === null) return undefined;
  return attributes[`${ep}/${clusterId}/${attributeId}`] as T | undefined;
}

// Attribute eines Nodes merken, damit nicht vor jedem Befehl get_node nötig ist
const nodeCache = new Map<string, MatterNode>();

export async function getNode(serverUrl: string, nodeId: number, refresh = false): Promise<MatterNode> {
  const key = `${normalizeMatterServerUrl(serverUrl)}#${nodeId}`;
  const cached = nodeCache.get(key);
  if (cached && !refresh) return cached;
  const node = await getMatterServer(serverUrl).send<MatterNode | null>('get_node', { node_id: nodeId });
  if (!node) throw new MatterServerError(t('Node {0} ist dem Matter-Server nicht bekannt', nodeId));
  nodeCache.set(key, node);
  return node;
}

export function rememberNode(serverUrl: string, node: MatterNode) {
  nodeCache.set(`${normalizeMatterServerUrl(serverUrl)}#${node.node_id}`, node);
}

// Zwischenspeicher aktuell halten, damit Befehle immer mit den neuesten Attributen arbeiten
function applyEventToCache(serverUrl: string, ev: MatterServerEvent) {
  const url = normalizeMatterServerUrl(serverUrl);
  if (ev.event === 'node_added' || ev.event === 'node_updated') {
    const node = ev.data as MatterNode;
    if (node && typeof node.node_id === 'number') nodeCache.set(`${url}#${node.node_id}`, node);
  } else if (ev.event === 'node_removed') {
    nodeCache.delete(`${url}#${String(ev.data)}`);
  } else if (ev.event === 'attribute_updated' && Array.isArray(ev.data)) {
    const [nodeId, path, value] = ev.data as [number, string, unknown];
    const node = nodeCache.get(`${url}#${nodeId}`);
    if (node) node.attributes = { ...node.attributes, [path]: value };
  }
}

export function getCachedNode(serverUrl: string, nodeId: number): MatterNode | undefined {
  return nodeCache.get(`${normalizeMatterServerUrl(serverUrl)}#${nodeId}`);
}
