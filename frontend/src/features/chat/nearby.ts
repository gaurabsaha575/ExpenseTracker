import { useSyncExternalStore } from 'react';

/**
 * Nearby chat: phones talk directly to each other (WebRTC data channels) with no internet and no server.
 * They only need to share a local network, for example one person's phone hotspot (it works without mobile data).
 * Pairing is done by showing and scanning QR codes, so nothing needs to be reachable on the internet.
 * One phone is the "host" and relays messages between the phones that joined it.
 */

export interface NearbyMessage {
  clientId: string;
  groupId: number;
  senderId: number;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface NearbyPeer {
  id: string;
  name: string;
  connected: boolean;
}

export interface NearbyStatus {
  role: 'host' | 'guest' | null;
  groupId: number | null;
  peers: NearbyPeer[];
  connectedCount: number;
}

interface Peer {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  name: string;
  connected: boolean;
}

interface Signal {
  k: 'o' | 'a';
  s: string;
  g?: number;
  n: string;
}

const RTC_CONFIG: RTCConfiguration = { iceServers: [] }; // no STUN/TURN: local network only

/* --------------------------------------------------------------- encoding */

function toB64Url(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function encodeSignal(signal: Signal): Promise<string> {
  const text = JSON.stringify(signal);
  if (typeof CompressionStream !== 'undefined') {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return 'z' + toB64Url(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  return 'r' + toB64Url(new TextEncoder().encode(text));
}

async function decodeSignal(code: string): Promise<Signal> {
  const clean = code.trim();
  const bytes = fromB64Url(clean.slice(1));
  let text: string;
  if (clean[0] === 'z') {
    const stream = new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    text = await new Response(stream).text();
  } else {
    text = new TextDecoder().decode(bytes);
  }
  const parsed = JSON.parse(text) as Signal;
  if (!parsed || typeof parsed.s !== 'string') throw new Error('invalid');
  return parsed;
}

function waitForIce(pc: RTCPeerConnection, timeoutMs = 3500): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
    pc.addEventListener('icegatheringstatechange', check);
    window.setTimeout(done, timeoutMs);
  });
}

function shortId(): string {
  return Math.random().toString(36).slice(2, 8);
}

/* ------------------------------------------------------------------- room */

class NearbyRoom {
  private role: 'host' | 'guest' | null = null;
  private groupId: number | null = null;
  private selfName = '';
  private peers = new Map<string, Peer>();
  private seen = new Set<string>();
  private messageListeners = new Set<(m: NearbyMessage) => void>();
  private statusListeners = new Set<() => void>();
  private snapshot: NearbyStatus = { role: null, groupId: null, peers: [], connectedCount: 0 };

  getSnapshot = (): NearbyStatus => this.snapshot;

  subscribe = (cb: () => void) => {
    this.statusListeners.add(cb);
    return () => {
      this.statusListeners.delete(cb);
    };
  };

  onMessage(cb: (m: NearbyMessage) => void) {
    this.messageListeners.add(cb);
    return () => {
      this.messageListeners.delete(cb);
    };
  }

  isActiveFor(groupId: number | null): boolean {
    return this.role !== null && this.groupId === groupId && this.snapshot.connectedCount > 0;
  }

  private emit() {
    const peers = [...this.peers.entries()].map(([id, p]) => ({ id, name: p.name, connected: p.connected }));
    this.snapshot = {
      role: this.role,
      groupId: this.groupId,
      peers,
      connectedCount: peers.filter((p) => p.connected).length,
    };
    this.statusListeners.forEach((l) => l());
  }

  /** Host: start a room for this group. */
  startHosting(groupId: number, name: string) {
    this.stop();
    this.role = 'host';
    this.groupId = groupId;
    this.selfName = name;
    this.emit();
  }

  /** Host: create an invitation (shown as a QR code) for one nearby friend. */
  async createInvite(): Promise<{ id: string; code: string }> {
    if (this.role !== 'host' || this.groupId === null) throw new Error('not hosting');
    const id = shortId();
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const dc = pc.createDataChannel('chat');
    this.peers.set(id, { pc, dc, name: 'Waiting for friend', connected: false });
    this.attach(id, pc, dc);
    await pc.setLocalDescription(await pc.createOffer());
    await waitForIce(pc);
    const code = await encodeSignal({ k: 'o', s: pc.localDescription!.sdp, g: this.groupId, n: this.selfName });
    this.emit();
    return { id, code };
  }

  /** Host: finish pairing with the reply code the friend's phone produced. */
  async acceptReply(id: string, code: string) {
    const peer = this.peers.get(id);
    if (!peer) throw new Error('invite expired');
    const signal = await decodeSignal(code);
    if (signal.k !== 'a') throw new Error('not a reply code');
    peer.name = signal.n || 'Friend';
    await peer.pc.setRemoteDescription({ type: 'answer', sdp: signal.s });
    this.emit();
  }

  cancelInvite(id: string) {
    const peer = this.peers.get(id);
    if (peer && !peer.connected) {
      peer.pc.close();
      this.peers.delete(id);
      this.emit();
    }
  }

  /** Guest: join the host's room using the invitation code. Returns the reply code to show to the host. */
  async join(code: string, name: string): Promise<{ groupId: number; reply: string }> {
    const signal = await decodeSignal(code);
    if (signal.k !== 'o' || typeof signal.g !== 'number') throw new Error('not an invitation code');
    this.stop();
    this.role = 'guest';
    this.groupId = signal.g;
    this.selfName = name;
    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peers.set('host', { pc, dc: null, name: signal.n || 'Host', connected: false });
    pc.ondatachannel = (e) => this.attach('host', pc, e.channel);
    pc.onconnectionstatechange = () => this.handleState('host', pc);
    await pc.setRemoteDescription({ type: 'offer', sdp: signal.s });
    await pc.setLocalDescription(await pc.createAnswer());
    await waitForIce(pc);
    const reply = await encodeSignal({ k: 'a', s: pc.localDescription!.sdp, n: name });
    this.emit();
    return { groupId: signal.g, reply };
  }

  send(m: NearbyMessage) {
    this.seen.add(m.clientId);
    this.broadcast({ t: 'msg', m }, null);
  }

  stop() {
    this.peers.forEach((p) => p.pc.close());
    this.peers.clear();
    this.seen.clear();
    this.role = null;
    this.groupId = null;
    this.emit();
  }

  private attach(id: string, pc: RTCPeerConnection, dc: RTCDataChannel) {
    const peer = this.peers.get(id);
    if (!peer) return;
    peer.dc = dc;
    dc.onopen = () => {
      peer.connected = true;
      this.emit();
    };
    dc.onclose = () => this.drop(id);
    dc.onmessage = (e) => {
      try {
        const packet = JSON.parse(String(e.data)) as { t: 'msg'; m: NearbyMessage };
        if (packet.t === 'msg') this.receive(packet.m, id);
      } catch {
        /* ignore malformed packets */
      }
    };
    pc.onconnectionstatechange = () => this.handleState(id, pc);
  }

  private handleState(id: string, pc: RTCPeerConnection) {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
      this.drop(id);
    }
  }

  private drop(id: string) {
    const peer = this.peers.get(id);
    if (!peer) return;
    peer.pc.close();
    this.peers.delete(id);
    this.emit();
  }

  private receive(m: NearbyMessage, fromId: string) {
    if (this.seen.has(m.clientId)) return;
    this.seen.add(m.clientId);
    if (this.seen.size > 2000) this.seen = new Set([...this.seen].slice(-1000));
    this.messageListeners.forEach((l) => l(m));
    if (this.role === 'host') this.broadcast({ t: 'msg', m }, fromId); // relay to the other phones
  }

  private broadcast(packet: { t: 'msg'; m: NearbyMessage }, exceptId: string | null) {
    const data = JSON.stringify(packet);
    this.peers.forEach((p, id) => {
      if (id !== exceptId && p.connected && p.dc && p.dc.readyState === 'open') p.dc.send(data);
    });
  }
}

export const nearby = new NearbyRoom();

export function useNearbyStatus(): NearbyStatus {
  return useSyncExternalStore(nearby.subscribe, nearby.getSnapshot, nearby.getSnapshot);
}
