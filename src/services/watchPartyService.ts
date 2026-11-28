import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import {
  ensureWatchPartyAuth,
  getWatchPartyDb,
} from '../config/firebaseConfig';
import { logError, logEvent } from './appLogger';

export interface WatchPartyMediaPayload {
  providerId: string;
  mediaType: 'movie' | 'series';
  title: string;
  episodeTitle?: string;
  detailUrl: string;
  episodeUrl?: string;
  posterUrl?: string;
  sourceIndex: number;
}

export interface WatchPartyMember {
  uid: string;
  name: string;
  role: 'host' | 'guest';
  ready: boolean;
  joinedAt: number;
}

export interface WatchPartyJoinRequest {
  uid: string;
  name: string;
  requestedAt: number;
  status: 'pending' | 'rejected';
}

export interface WatchPartyPlaybackState {
  state: 'waiting' | 'playing' | 'paused';
  position: number;
  updatedAt: number;
  updatedByUid: string;
  updatedByName: string;
  action: 'init' | 'ready_start' | 'play' | 'pause' | 'seek';
  seq: number;
}

export interface WatchPartyGate {
  hostUid: string;
  hostName: string;
  locked: boolean;
  maxMembers: number;
  createdAt: number;
}

export interface WatchPartyRoomSnapshot {
  roomCode: string;
  gate: WatchPartyGate | null;
  members: WatchPartyMember[];
  pendingRequests: WatchPartyJoinRequest[];
  playback: WatchPartyPlaybackState | null;
}

export interface ActiveWatchPartySession {
  roomCode: string;
  role: 'host' | 'guest';
  myUid: string;
  myName: string;
  hostName: string;
  media: WatchPartyMediaPayload;
  maxMembers: number;
  locked: boolean;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let currentNickname = 'TV İzleyici';
let localSeqCounter = 1;

export function getWatchPartyNickname(): string {
  return currentNickname;
}

export function setWatchPartyNickname(name: string): string {
  const cleaned = name.trim().slice(0, 20);
  currentNickname = cleaned || 'TV İzleyici';
  return currentNickname;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function formatRoomCode(code: string): string {
  const clean = normalizeRoomCode(code);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)}-${clean.slice(3)}`;
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
    code += CODE_ALPHABET[idx];
  }
  return code;
}

function sanitizeMedia(media: WatchPartyMediaPayload): Record<string, any> {
  return {
    providerId: media.providerId,
    mediaType: media.mediaType,
    title: media.title,
    detailUrl: media.detailUrl,
    sourceIndex: Number.isFinite(media.sourceIndex) ? media.sourceIndex : 0,
    ...(media.episodeTitle ? { episodeTitle: media.episodeTitle } : {}),
    ...(media.episodeUrl ? { episodeUrl: media.episodeUrl } : {}),
    ...(media.posterUrl ? { posterUrl: media.posterUrl } : {}),
  };
}

/**
 * Yeni güvenli Birlikte İzle odası oluşturur (6 haneli kod + bekleme odası + onDisconnect temizliği).
 */
export async function createWatchPartyRoom(
  media: WatchPartyMediaPayload,
  hostName: string,
  maxMembers = 2
): Promise<ActiveWatchPartySession> {
  const uid = await ensureWatchPartyAuth();
  const db = getWatchPartyDb();
  const safeHostName = setWatchPartyNickname(hostName);

  let roomCode = generateRoomCode();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await get(ref(db, `rooms/${roomCode}/gate`));
    if (!existing.exists()) break;
    roomCode = generateRoomCode();
  }

  const now = Date.now();
  const safeMax = Math.max(2, Math.min(8, maxMembers));

  const roomData = {
    gate: {
      hostUid: uid,
      hostName: safeHostName,
      locked: false,
      maxMembers: safeMax,
      createdAt: now,
    },
    members: {
      [uid]: {
        name: safeHostName,
        role: 'host',
        ready: true,
        joinedAt: now,
      },
    },
    media: sanitizeMedia(media),
    playback: {
      state: 'waiting',
      position: 0,
      updatedAt: now,
      updatedByUid: uid,
      updatedByName: safeHostName,
      action: 'init',
      seq: ++localSeqCounter,
    },
  };

  const roomRef = ref(db, `rooms/${roomCode}`);
  await set(roomRef, roomData);
  await onDisconnect(roomRef).remove().catch(() => undefined);

  logEvent('WatchParty', 'room_created', {
    roomCode,
    maxMembers: safeMax,
    title: media.title,
  });

  return {
    roomCode,
    role: 'host',
    myUid: uid,
    myName: safeHostName,
    hostName: safeHostName,
    media,
    maxMembers: safeMax,
    locked: false,
  };
}

export interface JoinRequestCallbacks {
  onWaitingHost?: (hostName: string) => void;
  onApproved: (session: ActiveWatchPartySession) => void;
  onRejected: (reason: string) => void;
}

export interface JoinRequestHandle {
  cancel: () => Promise<void>;
}

/**
 * 6 haneli oda koduna katılma isteği gönderir; oda sahibi kabul edene kadar içerik bilgisi paylaşılmaz.
 */
export async function requestJoinWatchPartyRoom(
  rawCode: string,
  guestName: string,
  callbacks: JoinRequestCallbacks
): Promise<JoinRequestHandle> {
  const roomCode = normalizeRoomCode(rawCode);
  if (roomCode.length !== 6) {
    throw new Error('Lütfen 6 haneli geçerli bir oda kodu girin.');
  }

  const uid = await ensureWatchPartyAuth();
  const db = getWatchPartyDb();
  const safeGuestName = setWatchPartyNickname(guestName);

  const gateSnap = await get(ref(db, `rooms/${roomCode}/gate`));
  if (!gateSnap.exists()) {
    throw new Error('Bu koda ait aktif bir oda bulunamadı.');
  }

  const gate = gateSnap.val() as WatchPartyGate;
  if (gate.hostUid === uid) {
    throw new Error('Kendi kurduğunuz odaya misafir olarak katılamazsınız.');
  }
  if (gate.locked) {
    throw new Error('Bu oda şu anda kilitli veya katılımcı sınırı dolu.');
  }

  const reqRef = ref(db, `rooms/${roomCode}/joinRequests/${uid}`);
  await set(reqRef, {
    name: safeGuestName,
    requestedAt: Date.now(),
    status: 'pending',
  });
  await onDisconnect(reqRef).remove().catch(() => undefined);

  callbacks.onWaitingHost?.(gate.hostName || 'Oda Sahibi');

  let settled = false;
  let unsubMember: (() => void) | null = null;
  let unsubReq: (() => void) | null = null;

  const cleanupListeners = () => {
    unsubMember?.();
    unsubReq?.();
    unsubMember = null;
    unsubReq = null;
  };

  const memberRef = ref(db, `rooms/${roomCode}/members/${uid}`);
  unsubMember = onValue(memberRef, async (snap) => {
    if (settled || !snap.exists()) return;
    settled = true;
    cleanupListeners();

    try {
      await onDisconnect(memberRef).remove().catch(() => undefined);
      const mediaSnap = await get(ref(db, `rooms/${roomCode}/media`));
      if (!mediaSnap.exists()) {
        throw new Error('Oda medya bilgisi alınamadı.');
      }
      const media = mediaSnap.val() as WatchPartyMediaPayload;
      logEvent('WatchParty', 'guest_approved', { roomCode, uid });

      callbacks.onApproved({
        roomCode,
        role: 'guest',
        myUid: uid,
        myName: safeGuestName,
        hostName: gate.hostName || 'Oda Sahibi',
        media,
        maxMembers: gate.maxMembers || 2,
        locked: Boolean(gate.locked),
      });
    } catch (err: any) {
      logError('WatchParty', 'approved_media_error', err, { roomCode });
      callbacks.onRejected(err?.message || 'Oda içeriği yüklenemedi.');
    }
  });

  unsubReq = onValue(reqRef, (snap) => {
    if (settled || !snap.exists()) return;
    const val = snap.val();
    if (val?.status === 'rejected') {
      settled = true;
      cleanupListeners();
      remove(reqRef).catch(() => undefined);
      callbacks.onRejected('Oda sahibi katılma isteğinizi kabul etmedi.');
    }
  });

  return {
    cancel: async () => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      await remove(reqRef).catch(() => undefined);
    },
  };
}

/**
 * Oda sahibi bekleme odasındaki misafiri onaylar; oda limitine ulaşınca kapıyı otomatik kilitler.
 */
export async function approveJoinRequest(
  roomCode: string,
  guestUid: string,
  guestName: string,
  maxMembers: number,
  currentMemberCount: number
): Promise<void> {
  const db = getWatchPartyDb();
  const now = Date.now();
  await set(ref(db, `rooms/${roomCode}/members/${guestUid}`), {
    name: guestName,
    role: 'guest',
    ready: false,
    joinedAt: now,
  });
  await remove(ref(db, `rooms/${roomCode}/joinRequests/${guestUid}`));

  if (currentMemberCount + 1 >= maxMembers) {
    await update(ref(db, `rooms/${roomCode}/gate`), { locked: true });
  }
  logEvent('WatchParty', 'host_approved', { roomCode, guestUid });
}

export async function rejectJoinRequest(
  roomCode: string,
  guestUid: string
): Promise<void> {
  const db = getWatchPartyDb();
  const reqRef = ref(db, `rooms/${roomCode}/joinRequests/${guestUid}`);
  await update(reqRef, { status: 'rejected' });
  setTimeout(() => {
    remove(reqRef).catch(() => undefined);
  }, 1500);
}

export async function setRoomLocked(
  roomCode: string,
  locked: boolean
): Promise<void> {
  const db = getWatchPartyDb();
  await update(ref(db, `rooms/${roomCode}/gate`), { locked });
}

export async function setMemberReady(
  roomCode: string,
  ready: boolean
): Promise<void> {
  const uid = await ensureWatchPartyAuth();
  const db = getWatchPartyDb();
  await update(ref(db, `rooms/${roomCode}/members/${uid}`), { ready });
}

export async function sendPlaybackSync(
  roomCode: string,
  senderName: string,
  payload: {
    state: 'waiting' | 'playing' | 'paused';
    position: number;
    action: 'init' | 'ready_start' | 'play' | 'pause' | 'seek';
  }
): Promise<void> {
  const uid = await ensureWatchPartyAuth();
  const db = getWatchPartyDb();
  await set(ref(db, `rooms/${roomCode}/playback`), {
    state: payload.state,
    position: Math.max(0, Number(payload.position.toFixed(2))),
    updatedAt: Date.now(),
    updatedByUid: uid,
    updatedByName: senderName || currentNickname,
    action: payload.action,
    seq: ++localSeqCounter,
  });
}

/**
 * Oda alt düğümlerini (gate, members, playback ve host ise joinRequests) güvenli şekilde dinler.
 */
export function subscribeToRoom(
  roomCode: string,
  isHost: boolean,
  onUpdate: (snapshot: WatchPartyRoomSnapshot) => void,
  onRoomClosed?: () => void
): () => void {
  const db = getWatchPartyDb();
  const state: WatchPartyRoomSnapshot = {
    roomCode,
    gate: null,
    members: [],
    pendingRequests: [],
    playback: null,
  };
  let hadGateOnce = false;

  const emit = () => {
    onUpdate({
      roomCode,
      gate: state.gate,
      members: [...state.members],
      pendingRequests: [...state.pendingRequests],
      playback: state.playback,
    });
  };

  const unsubGate = onValue(ref(db, `rooms/${roomCode}/gate`), (snap) => {
    if (!snap.exists()) {
      state.gate = null;
      emit();
      if (hadGateOnce && !isHost) {
        onRoomClosed?.();
      }
      return;
    }
    hadGateOnce = true;
    state.gate = snap.val() as WatchPartyGate;
    emit();
  });

  const unsubMembers = onValue(ref(db, `rooms/${roomCode}/members`), (snap) => {
    if (!snap.exists()) {
      state.members = [];
      emit();
      return;
    }
    const raw = snap.val() as Record<string, any>;
    state.members = Object.keys(raw)
      .map((k) => ({
        uid: k,
        name: raw[k]?.name || 'İzleyici',
        role: raw[k]?.role === 'host' ? ('host' as const) : ('guest' as const),
        ready: Boolean(raw[k]?.ready),
        joinedAt: Number(raw[k]?.joinedAt || 0),
      }))
      .sort((a, b) => a.joinedAt - b.joinedAt);
    emit();
  });

  const unsubPlayback = onValue(ref(db, `rooms/${roomCode}/playback`), (snap) => {
    state.playback = snap.exists()
      ? (snap.val() as WatchPartyPlaybackState)
      : null;
    emit();
  });

  let unsubRequests: (() => void) | null = null;
  if (isHost) {
    unsubRequests = onValue(
      ref(db, `rooms/${roomCode}/joinRequests`),
      (snap) => {
        if (!snap.exists()) {
          state.pendingRequests = [];
          emit();
          return;
        }
        const raw = snap.val() as Record<string, any>;
        state.pendingRequests = Object.keys(raw)
          .map((k) => ({
            uid: k,
            name: raw[k]?.name || 'Misafir',
            requestedAt: Number(raw[k]?.requestedAt || 0),
            status:
              raw[k]?.status === 'rejected'
                ? ('rejected' as const)
                : ('pending' as const),
          }))
          .filter((req) => req.status === 'pending')
          .sort((a, b) => a.requestedAt - b.requestedAt);
        emit();
      }
    );
  }

  return () => {
    unsubGate();
    unsubMembers();
    unsubPlayback();
    unsubRequests?.();
  };
}

export async function leaveWatchPartyRoom(
  roomCode: string,
  isHost: boolean
): Promise<void> {
  try {
    const uid = await ensureWatchPartyAuth();
    const db = getWatchPartyDb();
    if (isHost) {
      await remove(ref(db, `rooms/${roomCode}`));
    } else {
      await remove(ref(db, `rooms/${roomCode}/members/${uid}`));
    }
    logEvent('WatchParty', 'room_left', { roomCode, isHost });
  } catch (err) {
    logError('WatchParty', 'leave_error', err, { roomCode, isHost });
  }
}
