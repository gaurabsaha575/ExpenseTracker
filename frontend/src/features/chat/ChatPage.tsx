import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Clock, MessageCircle, Plus, Radio, Send, Users, WifiOff, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { chatApi, friendsApi, groupsApi } from '@/api/endpoints';
import { useAuth } from '@/context/AuthContext';
import { cn, getInitials } from '@/lib/utils';
import type { ChatConversation, ChatMessage } from '@/types';
import { Button } from '@/components/ui/Button';
import { nearby, useNearbyStatus, type NearbyMessage } from './nearby';
import { NearbyPanel } from './NearbyPanel';

/* ------------------------------------------------------------------ storage */

interface OutboxItem {
  clientId: string;
  groupId: number;
  content: string;
  createdAt: string;
}

const OUTBOX_KEY = 'spendwise_chat_outbox';
const CONVS_KEY = 'spendwise_chat_conversations';
const cacheKey = (groupId: number) => `spendwise_chat_messages_${groupId}`;
const seenKey = (groupId: number) => `spendwise_chat_seen_${groupId}`;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: chat still works, just without the offline copy */
  }
}

function newClientId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/* --------------------------------------------------------------- time helpers */

/** The server sends times without a zone (UTC). Treat them as UTC so they show correctly in local time. */
function parseServerTime(iso: string): number {
  const trimmed = iso.replace(/(\.\d{3})\d+/, '$1');
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(trimmed);
  return Date.parse(hasZone ? trimmed : `${trimmed}Z`);
}

function timeLabel(at: number | string) {
  const ms = typeof at === 'number' ? at : parseServerTime(at);
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function dayLabel(ms: number) {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

/* --------------------------------------------------------------- sync hook */

type DisplayState = 'sent' | 'pending' | 'nearby';

interface DisplayMsg {
  key: string;
  senderId: number;
  senderName: string;
  content: string;
  at: number;
  mine: boolean;
  state: DisplayState;
}

const nearbyKey = (groupId: number) => `spendwise_chat_nearby_${groupId}`;

/**
 * Messages are written to a local outbox first and sent when the network allows. When phones are paired in
 * Nearby mode they also exchange messages directly. Every message has a client generated id, so the same
 * message arriving by Nearby and later from the server is shown once.
 */
function useChatRoom(groupId: number | null, me: { id: number; name: string } | null) {
  const meId = me?.id ?? null;
  const meName = me?.name ?? 'You';
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [nearbyMsgs, setNearbyMsgs] = useState<NearbyMessage[]>([]);
  const [outbox, setOutbox] = useState<OutboxItem[]>(() => readJson<OutboxItem[]>(OUTBOX_KEY, []));
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const lastIdRef = useRef(0);
  const flushing = useRef(false);

  useEffect(() => {
    if (!groupId) {
      setMessages([]);
      setNearbyMsgs([]);
      lastIdRef.current = 0;
      return;
    }
    const cached = readJson<ChatMessage[]>(cacheKey(groupId), []);
    setMessages(cached);
    setNearbyMsgs(readJson<NearbyMessage[]>(nearbyKey(groupId), []));
    lastIdRef.current = cached.length ? cached[cached.length - 1].id : 0;
  }, [groupId]);

  // Messages that arrive directly from nearby phones.
  useEffect(() => {
    if (!groupId) return;
    return nearby.onMessage((m) => {
      if (m.groupId !== groupId || m.senderId === meId) return;
      setNearbyMsgs((prev) => {
        if (prev.some((p) => p.clientId === m.clientId)) return prev;
        const next = [...prev, m].slice(-200);
        writeJson(nearbyKey(groupId), next);
        return next;
      });
    });
  }, [groupId, meId]);

  const merge = useCallback(
    (incoming: ChatMessage[]) => {
      if (!groupId || incoming.length === 0) return;
      setMessages((prev) => {
        const byId = new Map<number, ChatMessage>(prev.map((m) => [m.id, m]));
        incoming.forEach((m) => byId.set(m.id, m));
        const next = [...byId.values()].sort((a, b) => a.id - b.id).slice(-200);
        writeJson(cacheKey(groupId), next);
        lastIdRef.current = next[next.length - 1].id;
        return next;
      });
      // Anything the server now has no longer needs its nearby copy.
      const confirmed = new Set(incoming.map((m) => m.clientId).filter(Boolean) as string[]);
      if (confirmed.size) {
        setNearbyMsgs((prev) => {
          const next = prev.filter((p) => !confirmed.has(p.clientId));
          if (next.length !== prev.length) writeJson(nearbyKey(groupId), next);
          return next.length !== prev.length ? next : prev;
        });
      }
    },
    [groupId]
  );

  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    flushing.current = true;
    try {
      let items = readJson<OutboxItem[]>(OUTBOX_KEY, []);
      for (const item of [...items]) {
        try {
          const sent = await chatApi.send(item.groupId, { content: item.content, clientId: item.clientId });
          items = items.filter((i) => i.clientId !== item.clientId);
          writeJson(OUTBOX_KEY, items);
          setOutbox(items);
          if (item.groupId === groupId) merge([{ ...sent, mine: true }]);
        } catch (err) {
          const status = isAxiosError(err) ? err.response?.status : undefined;
          if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
            // The server rejected this message for good (for example you left the group): drop it.
            items = items.filter((i) => i.clientId !== item.clientId);
            writeJson(OUTBOX_KEY, items);
            setOutbox(items);
            const msg = isAxiosError(err) ? (err.response?.data as { message?: string } | undefined)?.message : undefined;
            toast.error(msg ?? 'A message could not be sent');
          } else {
            break; // network or server hiccup: keep the rest and retry later
          }
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [groupId, merge]);

  const fetchNew = useCallback(async () => {
    if (!groupId || !navigator.onLine) return;
    try {
      const rows = await chatApi.messages(groupId, lastIdRef.current || undefined);
      if (rows.length) merge(rows);
      setOnline(true);
    } catch {
      /* offline or temporary server error: the saved copy stays on screen */
    }
  }, [groupId, merge]);

  useEffect(() => {
    if (!groupId) return;
    const tick = async () => {
      if (document.hidden) return;
      await flush();
      await fetchNew();
    };
    const handleOnline = () => {
      setOnline(true);
      void tick();
    };
    const handleOffline = () => setOnline(false);
    void tick();
    const timer = window.setInterval(() => void tick(), 3000);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [groupId, flush, fetchNew]);

  const send = useCallback(
    (content: string) => {
      if (!groupId) return;
      const item: OutboxItem = { clientId: newClientId(), groupId, content, createdAt: new Date().toISOString() };
      const next = [...readJson<OutboxItem[]>(OUTBOX_KEY, []), item];
      writeJson(OUTBOX_KEY, next);
      setOutbox(next);
      if (meId !== null && nearby.isActiveFor(groupId)) {
        nearby.send({ clientId: item.clientId, groupId, senderId: meId, senderName: meName, content, createdAt: item.createdAt });
      }
      void flush();
    },
    [groupId, flush, meId, meName]
  );

  const items = useMemo<DisplayMsg[]>(() => {
    const serverClientIds = new Set(messages.map((m) => m.clientId).filter(Boolean) as string[]);
    const list: DisplayMsg[] = messages.map((m) => ({
      key: `s${m.id}`,
      senderId: m.senderId,
      senderName: m.senderName,
      content: m.content,
      at: parseServerTime(m.createdAt),
      mine: m.mine,
      state: 'sent',
    }));
    nearbyMsgs
      .filter((m) => !serverClientIds.has(m.clientId))
      .forEach((m) =>
        list.push({ key: `n${m.clientId}`, senderId: m.senderId, senderName: m.senderName, content: m.content, at: Date.parse(m.createdAt), mine: false, state: 'nearby' })
      );
    outbox
      .filter((o) => o.groupId === groupId && !serverClientIds.has(o.clientId))
      .forEach((o) =>
        list.push({ key: `p${o.clientId}`, senderId: meId ?? 0, senderName: meName, content: o.content, at: Date.parse(o.createdAt), mine: true, state: 'pending' })
      );
    return list.sort((a, b) => a.at - b.at);
  }, [messages, nearbyMsgs, outbox, groupId, meId, meName]);

  return { items, send, online, lastServerId: messages.length ? messages[messages.length - 1].id : 0 };
}

/* -------------------------------------------------------------------- room */

function ChatRoom({ conversation, onBack }: { conversation: ChatConversation; onBack: () => void }) {
  const { user } = useAuth();
  const me = useMemo(() => (user ? { id: user.id, name: user.fullName } : null), [user]);
  const { items, send, online, lastServerId } = useChatRoom(conversation.groupId, me);
  const nearbyStatus = useNearbyStatus();
  const nearbyHere = nearbyStatus.role !== null && nearbyStatus.groupId === conversation.groupId;
  const nearbyLive = nearbyHere && nearbyStatus.connectedCount > 0;
  const [showNearby, setShowNearby] = useState(false);
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [items.length]);

  useEffect(() => {
    if (lastServerId) writeJson(seenKey(conversation.groupId), lastServerId);
  }, [lastServerId, conversation.groupId]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    send(value);
    setText('');
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit(e);
    }
  };

  let lastDay = '';
  let lastSender = -1;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-3 sm:gap-3 sm:px-4">
        <button type="button" onClick={onBack} aria-label="Back to chats" className="rounded-lg p-2 hover:bg-muted md:hidden">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
          {getInitials(conversation.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{conversation.name}</p>
          <p className="text-xs text-muted-foreground">
            {conversation.memberCount} members
            {nearbyLive ? ` · ${nearbyStatus.connectedCount} nearby` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNearby((v) => !v)}
          aria-pressed={showNearby}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
            nearbyLive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'text-primary hover:bg-primary/10'
          )}
        >
          <Radio className="h-4 w-4" /> Nearby
        </button>
        <Link to="/groups" className="hidden rounded-lg px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 sm:inline-flex">
          Split bills
        </Link>
      </div>

      {showNearby && me && <NearbyPanel groupId={conversation.groupId} selfName={me.name} onClose={() => setShowNearby(false)} />}

      {!online && (
        <div className="flex items-start gap-2 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {nearbyLive
              ? 'No internet, but nearby phones are connected. Messages reach them directly and sync to everyone when you are back online.'
              : 'No internet. Messages are saved and sent when you are back online. Use Nearby to chat with phones around you right now.'}
          </span>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto bg-muted/30 px-3 py-4 sm:px-4" aria-live="polite">
        {items.length === 0 && (
          <p className="mx-auto mt-10 max-w-xs text-center text-sm text-muted-foreground">No messages yet. Say hi and plan the trip.</p>
        )}
        {items.map((m) => {
          const day = dayLabel(m.at);
          const showDay = day !== lastDay;
          lastDay = day;
          const showName = !m.mine && (lastSender !== m.senderId || showDay);
          lastSender = m.mine ? -1 : m.senderId;
          return (
            <div key={m.key}>
              {showDay && (
                <div className="my-3 flex justify-center">
                  <span className="rounded-full bg-background px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm">{day}</span>
                </div>
              )}
              <div className={cn('flex', m.mine ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[82%] rounded-2xl px-3.5 py-2 text-sm shadow-sm sm:max-w-[70%]',
                    m.mine ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md bg-background',
                    m.state === 'pending' && 'opacity-80'
                  )}
                >
                  {showName && <p className="mb-0.5 text-xs font-semibold text-primary">{m.senderName}</p>}
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  <p className={cn('mt-0.5 flex items-center justify-end gap-1 text-[10px]', m.mine ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                    {m.state === 'pending' && <Clock className="h-3 w-3" />}
                    {m.state === 'nearby' && <Radio className="h-3 w-3" />}
                    {timeLabel(m.at)}
                    {m.state === 'pending' && (online ? ' · Sending' : nearbyLive ? ' · Sent nearby, will sync' : ' · Waiting for network')}
                    {m.state === 'nearby' && ' · via nearby'}
                    {m.mine && m.state === 'sent' && <Check className="h-3 w-3" />}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 border-t bg-card p-3">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          maxLength={2000}
          placeholder="Type a message"
          aria-label="Message"
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border bg-background px-4 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
        <Button type="submit" size="icon" className="h-11 w-11 shrink-0 rounded-full" disabled={!text.trim()} aria-label="Send message">
          <Send className="h-5 w-5" />
        </Button>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------- page */

export function ChatPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [activeId, setActiveId] = useState<number | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [picked, setPicked] = useState<{ userCode: string; fullName: string }[]>([]);
  const [creating, setCreating] = useState(false);

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['chat-conversations'],
    queryFn: async () => {
      const list = await chatApi.conversations();
      writeJson(CONVS_KEY, list);
      return list;
    },
    initialData: () => readJson<ChatConversation[]>(CONVS_KEY, []),
    refetchInterval: 8000,
  });
  const { data: friendsData } = useQuery({ queryKey: ['friends'], queryFn: friendsApi.overview });
  const friends = friendsData?.friends ?? [];

  const active = conversations.find((c) => c.groupId === activeId) ?? null;

  const togglePick = (f: { userCode: string; fullName: string }) =>
    setPicked((prev) => (prev.some((p) => p.userCode === f.userCode) ? prev.filter((p) => p.userCode !== f.userCode) : [...prev, f]));

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setCreating(true);
    try {
      const created = await groupsApi.create({
        name: groupName.trim(),
        members: picked.map((p) => ({ userCode: p.userCode })),
      });
      setGroupName('');
      setPicked([]);
      setShowNew(false);
      await queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      setActiveId(created.id);
      toast.success('Trip group created');
    } catch {
      toast.error('Could not create the group');
    } finally {
      setCreating(false);
    }
  };

  const unread = (c: ChatConversation) => Boolean(c.lastMessageId && c.lastMessageId > readJson<number>(seenKey(c.groupId), 0) && c.groupId !== activeId);

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <MessageCircle className="h-6 w-6 text-primary" /> Trip Chat
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Plan trips with your friends. No internet? Messages send when you reconnect, and Nearby lets phones chat directly.
        </p>
      </div>

      <div className="grid h-[calc(100dvh-13rem)] min-h-[460px] grid-cols-1 overflow-hidden rounded-2xl border bg-card shadow-card md:grid-cols-[320px_minmax(0,1fr)]">
        {/* conversation list */}
        <div className={cn('flex min-h-0 flex-col border-r', active ? 'hidden md:flex' : 'flex')}>
          <div className="flex items-center justify-between border-b px-4 py-3">
            <p className="text-sm font-semibold">Chats</p>
            <Button size="sm" variant={showNew ? 'outline' : 'default'} onClick={() => setShowNew((v) => !v)}>
              {showNew ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {showNew ? 'Close' : 'New trip'}
            </Button>
          </div>

          {showNew && (
            <form onSubmit={createGroup} className="space-y-3 border-b bg-muted/40 p-3">
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Trip name (e.g. Goa 2027)"
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              />
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Add friends</p>
                {friends.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No friends yet.{' '}
                    <Link to="/friends" className="font-semibold text-primary">
                      Invite friends
                    </Link>{' '}
                    first.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {friends.map((f) => {
                      const on = picked.some((p) => p.userCode === f.userCode);
                      return (
                        <button
                          key={f.userId}
                          type="button"
                          aria-pressed={on}
                          onClick={() => togglePick({ userCode: f.userCode, fullName: f.fullName })}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition',
                            on ? 'border-primary bg-primary/10 text-primary' : 'bg-background text-muted-foreground'
                          )}
                        >
                          {on && <Check className="h-3 w-3" />} {f.fullName}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <Button type="submit" className="w-full" isLoading={creating} disabled={!groupName.trim()}>
                Create trip group
              </Button>
            </form>
          )}

          <ul className="min-h-0 flex-1 overflow-y-auto">
            {conversations.length === 0 && !isLoading && (
              <li className="p-6 text-center text-sm text-muted-foreground">
                <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                No trip groups yet. Tap <span className="font-semibold text-foreground">New trip</span> to start one.
              </li>
            )}
            {conversations.map((c) => (
              <li key={c.groupId}>
                <button
                  type="button"
                  onClick={() => setActiveId(c.groupId)}
                  className={cn(
                    'flex w-full items-center gap-3 border-b px-4 py-3 text-left transition hover:bg-muted/50',
                    activeId === c.groupId && 'bg-primary/5'
                  )}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
                    {getInitials(c.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{c.name}</p>
                      {c.lastAt && <span className="shrink-0 text-[11px] text-muted-foreground">{timeLabel(c.lastAt)}</span>}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className={cn('truncate text-xs', unread(c) ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                        {c.lastMessage ? `${c.lastSender === user?.fullName ? 'You' : c.lastSender?.split(' ')[0]}: ${c.lastMessage}` : `${c.memberCount} members`}
                      </p>
                      {unread(c) && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Unread messages" />}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* conversation */}
        <div className={cn('min-h-0', active ? 'block' : 'hidden md:block')}>
          {active ? (
            <ChatRoom key={active.groupId} conversation={active} onBack={() => setActiveId(null)} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground">
              <MessageCircle className="h-12 w-12 opacity-30" />
              <p className="text-sm">Pick a trip group to start chatting.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
