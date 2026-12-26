import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DoorOpen,
  Hash,
  LogOut,
  MessageSquarePlus,
  MessagesSquare,
  Plus,
  Radio,
  Send,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { Badge, EmptyState, LoadingState, PageHeader } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { formatRelative, formatTime, initials } from '../lib/format';

interface Member {
  id: string;
  userId: string;
  role: string;
  lastReadAt?: string | null;
  user: { id: string; name: string; avatarUrl?: string | null; role: string };
}

interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  kind: string;
  body: string;
  createdAt: string;
  sender: { id: string; name: string; avatarUrl?: string | null; role: string };
}

interface RoomSummary {
  id: string;
  kind: 'DIRECT' | 'COURSE' | 'STUDY' | string;
  name?: string | null;
  joinCode?: string | null;
  courseId?: string | null;
  createdAt: string;
  members: Member[];
  lastMessage?: ChatMessage | null;
  unreadCount: number;
}

interface RoomDetail {
  id: string;
  kind: string;
  name?: string | null;
  joinCode?: string | null;
  courseId?: string | null;
  createdAt: string;
  members: Member[];
  creator?: { id: string; name: string };
}

interface UserOption {
  id: string;
  name: string;
  email: string;
  role: string;
}

type Panel = 'none' | 'direct' | 'study' | 'join';

export default function Chat() {
  const { roomId } = useParams<{ roomId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, isConnected } = useSocket();

  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);

  const [panel, setPanel] = useState<Panel>('none');
  const [directUserId, setDirectUserId] = useState('');
  const [studyName, setStudyName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [panelBusy, setPanelBusy] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimers = useRef<Map<string, number>>(new Map());

  const loadRooms = async () => {
    try {
      const res = await api.get('/rooms', { params: { mine: 'true' } });
      setRooms(res.data.rooms || []);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to load rooms'));
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    loadRooms();
    api
      .get('/users')
      .then((res) => setUsers(res.data.users || []))
      .catch(() => undefined);

    return () => {
      typingTimers.current.forEach((timer) => window.clearTimeout(timer));
      typingTimers.current.clear();
    };
  }, []);

  // Auto-select the first room when none is in the URL
  useEffect(() => {
    if (!loadingRooms && !roomId && rooms.length > 0) {
      navigate(`/chat/${rooms[0].id}`, { replace: true });
    }
  }, [loadingRooms, roomId, rooms, navigate]);

  // Load active room + messages
  useEffect(() => {
    if (!roomId) {
      setActiveRoom(null);
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingRoom(true);
    setTypingUsers([]);
    setInput('');
    Promise.all([api.get(`/rooms/${roomId}`), api.get(`/rooms/${roomId}/messages`)])
      .then(([roomRes, msgRes]) => {
        if (cancelled) return;
        setActiveRoom(roomRes.data.room);
        setMessages(msgRes.data.messages || []);
        setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)));
        api.post(`/rooms/${roomId}/read`).catch(() => undefined);
      })
      .catch((error) => {
        if (cancelled) return;
        setActiveRoom(null);
        setMessages([]);
        toast.error(getErrorMessage(error, 'Failed to open room'));
      })
      .finally(() => {
        if (!cancelled) setLoadingRoom(false);
      });
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  // Join socket room for realtime delivery
  useEffect(() => {
    if (!socket || !roomId) return;
    const join = () => socket.emit('room:join', roomId, () => undefined);
    if (socket.connected) join();
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
    };
  }, [socket, roomId]);

  // Realtime listeners
  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (message: ChatMessage) => {
      if (!message?.id) return;
      setMessages((prev) => {
        if (message.roomId !== roomId) return prev;
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      setRooms((prev) =>
        prev.map((room) => {
          if (room.id !== message.roomId) return room;
          const isActive = message.roomId === roomId;
          const fromOther = message.senderId !== user?.id;
          return {
            ...room,
            lastMessage: message,
            unreadCount: isActive ? 0 : fromOther ? room.unreadCount + 1 : room.unreadCount,
          };
        })
      );
      if (message.roomId === roomId && message.senderId !== user?.id) {
        api.post(`/rooms/${roomId}/read`).catch(() => undefined);
      }
    };

    const onRoomUpdated = (data: { roomId: string; members: Member[] }) => {
      setActiveRoom((prev) =>
        prev && prev.id === data.roomId ? { ...prev, members: data.members as Member[] } : prev
      );
    };

    const onTyping = (data: { userId: string; isTyping: boolean }) => {
      if (!data?.userId) return;
      const existing = typingTimers.current.get(data.userId);
      if (existing) window.clearTimeout(existing);

      if (data.isTyping) {
        setTypingUsers((prev) => (prev.includes(data.userId) ? prev : [...prev, data.userId]));
        const timer = window.setTimeout(() => {
          setTypingUsers((prev) => prev.filter((id) => id !== data.userId));
          typingTimers.current.delete(data.userId);
        }, 3500);
        typingTimers.current.set(data.userId, timer);
      } else {
        typingTimers.current.delete(data.userId);
        setTypingUsers((prev) => prev.filter((id) => id !== data.userId));
      }
    };

    socket.on('message:new', onNewMessage);
    socket.on('room:updated', onRoomUpdated);
    socket.on('typing', onTyping);

    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('room:updated', onRoomUpdated);
      socket.off('typing', onTyping);
    };
  }, [socket, roomId, user?.id]);

  // Scroll to newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, typingUsers, loadingRoom]);

  const roomTitle = (room: { kind: string; name?: string | null; members?: Member[] }) => {
    if (room.name) return room.name;
    if (room.kind === 'DIRECT') {
      const others = (room.members || []).filter((m) => m.userId !== user?.id);
      return others.map((m) => m.user.name).join(', ') || 'Direct message';
    }
    return 'Study room';
  };

  const totalUnread = useMemo(() => rooms.reduce((sum, r) => sum + (r.unreadCount || 0), 0), [rooms]);
  const otherUsers = users.filter((u) => u.id !== user?.id);

  const openPanel = (next: Panel) => {
    setPanel((prev) => (prev === next ? 'none' : next));
    setDirectUserId('');
    setStudyName('');
    setJoinCode('');
  };

  const handleDirect = async (e: FormEvent) => {
    e.preventDefault();
    if (!directUserId) return;
    setPanelBusy(true);
    try {
      const res = await api.post('/rooms/direct', { userId: directUserId });
      const id = res.data.room?.id as string;
      await loadRooms();
      setPanel('none');
      if (id) navigate(`/chat/${id}`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to start conversation'));
    } finally {
      setPanelBusy(false);
    }
  };

  const handleStudy = async (e: FormEvent) => {
    e.preventDefault();
    setPanelBusy(true);
    try {
      const res = await api.post('/rooms/study', { name: studyName.trim() });
      const room = res.data.room as { id: string; joinCode?: string };
      await loadRooms();
      setPanel('none');
      toast.success(`Study room created! Share code: ${room.joinCode}`);
      navigate(`/chat/${room.id}`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to create room'));
    } finally {
      setPanelBusy(false);
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setPanelBusy(true);
    try {
      const code = joinCode.trim().toUpperCase();
      await api.post('/rooms/join', { code });
      const res = await api.get('/rooms', { params: { mine: 'true' } });
      const loaded: RoomSummary[] = res.data.rooms || [];
      setRooms(loaded);
      setPanel('none');
      const joined = loaded.find((r) => r.joinCode === code);
      toast.success('Joined the study room!');
      if (joined) navigate(`/chat/${joined.id}`);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to join room'));
    } finally {
      setPanelBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!roomId || !activeRoom) return;
    if (!window.confirm('Leave this room? You can rejoin study rooms with their code.')) return;
    try {
      await api.post(`/rooms/${roomId}/leave`);
      toast.success('Left the room.');
      setActiveRoom(null);
      setMessages([]);
      navigate('/chat');
      setLoadingRooms(true);
      const res = await api.get('/rooms', { params: { mine: 'true' } });
      setRooms(res.data.rooms || []);
      setLoadingRooms(false);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to leave room'));
    }
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    if (!roomId || !input.trim()) return;
    if (!socket || !socket.connected) {
      toast.error('Realtime connection is offline. Please wait a moment and try again.');
      return;
    }
    const body = input.trim();
    setInput('');
    socket.emit('typing', { roomId, isTyping: false });
    setSending(true);
    socket.emit(
      'message:send',
      { roomId, body, clientId: `${Date.now()}-${Math.random()}` },
      (res: { error?: string; success?: boolean; message?: ChatMessage }) => {
        setSending(false);
        if (res?.error) {
          toast.error(res.error);
          setInput(body);
          return;
        }
        if (res?.message) {
          const created = res.message;
          setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
          setRooms((prev) =>
            prev.map((r) => (r.id === roomId ? { ...r, lastMessage: created, unreadCount: 0 } : r))
          );
        }
      }
    );
  };

  const handleTyping = (value: string) => {
    setInput(value);
    if (socket && roomId) {
      socket.emit('typing', { roomId, isTyping: value.length > 0 });
    }
  };

  const typingNames = typingUsers
    .filter((id) => id !== user?.id)
    .map((id) => activeRoom?.members.find((m) => m.userId === id)?.user.name || 'Someone');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Messages & Study Rooms"
        description="Chat in real time with mentors and classmates, or start a live study session."
      >
        <Badge tone={isConnected ? 'green' : 'amber'}>
          <span className={`h-2 w-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          {isConnected ? 'Realtime connected' : 'Connecting...'}
        </Badge>
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[330px_1fr]">
        {/* Rooms sidebar */}
        <div className="flex max-h-[calc(100vh-12rem)] min-h-[520px] flex-col overflow-hidden border bg-card">
          <div className="border-b p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <MessagesSquare className="h-4 w-4 text-primary" /> Conversations
                {totalUnread > 0 && <Badge tone="red">{totalUnread}</Badge>}
              </h2>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              <Button
                size="sm"
                variant={panel === 'direct' ? 'default' : 'outline'}
                className="px-2 text-xs"
                onClick={() => openPanel('direct')}
              >
                <MessageSquarePlus className="mr-1 h-3.5 w-3.5" /> Direct
              </Button>
              <Button
                size="sm"
                variant={panel === 'study' ? 'default' : 'outline'}
                className="px-2 text-xs"
                onClick={() => openPanel('study')}
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> Room
              </Button>
              <Button
                size="sm"
                variant={panel === 'join' ? 'default' : 'outline'}
                className="px-2 text-xs"
                onClick={() => openPanel('join')}
              >
                <DoorOpen className="mr-1 h-3.5 w-3.5" /> Join
              </Button>
            </div>
          </div>

          {panel !== 'none' && (
            <div className="border-b bg-muted/30 p-4">
              {panel === 'direct' && (
                <form onSubmit={handleDirect} className="space-y-2.5">
                  <Label htmlFor="direct-user" className="text-xs">
                    Start a direct conversation
                  </Label>
                  <select
                    id="direct-user"
                    className="select-input"
                    value={directUserId}
                    onChange={(e) => setDirectUserId(e.target.value)}
                    required
                  >
                    <option value="">Choose a person...</option>
                    {otherUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role.toLowerCase()})
                      </option>
                    ))}
                  </select>
                  <Button type="submit" size="sm" className="w-full" disabled={panelBusy || !directUserId}>
                    <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                    {panelBusy ? 'Starting...' : 'Start chat'}
                  </Button>
                </form>
              )}

              {panel === 'study' && (
                <form onSubmit={handleStudy} className="space-y-2.5">
                  <Label htmlFor="study-name" className="text-xs">
                    New study room
                  </Label>
                  <Input
                    id="study-name"
                    value={studyName}
                    onChange={(e) => setStudyName(e.target.value)}
                    placeholder="e.g. React Study Group"
                    minLength={5}
                    maxLength={100}
                    required
                  />
                  <Button type="submit" size="sm" className="w-full" disabled={panelBusy}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    {panelBusy ? 'Creating...' : 'Create room'}
                  </Button>
                </form>
              )}

              {panel === 'join' && (
                <form onSubmit={handleJoin} className="space-y-2.5">
                  <Label htmlFor="join-code" className="text-xs">
                    Join with a 6-character code
                  </Label>
                  <Input
                    id="join-code"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. STUDY1"
                    minLength={6}
                    maxLength={6}
                    required
                    className="uppercase tracking-widest"
                  />
                  <Button type="submit" size="sm" className="w-full" disabled={panelBusy}>
                    <DoorOpen className="mr-1.5 h-3.5 w-3.5" />
                    {panelBusy ? 'Joining...' : 'Join room'}
                  </Button>
                </form>
              )}
            </div>
          )}

          <div className="thin-scroll flex-1 overflow-y-auto p-2">
            {loadingRooms ? (
              <LoadingState label="Loading conversations..." />
            ) : rooms.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">
                No conversations yet. Start a direct chat or create a study room above.
              </div>
            ) : (
              <div className="space-y-1">
                {rooms.map((room) => {
                  const active = room.id === roomId;
                  const title = roomTitle(room);
                  const last = room.lastMessage;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => navigate(`/chat/${room.id}`)}
                      className={`flex w-full items-start gap-3 rounded-lg p-3 text-left transition ${
                        active ? 'bg-primary/10' : 'hover:bg-accent'
                      }`}
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                          room.kind === 'DIRECT'
                            ? 'bg-primary'
                            : room.kind === 'COURSE'
                              ? 'bg-[hsl(var(--teal))]'
                              : 'bg-secondary'
                        }`}
                      >
                        {room.kind === 'DIRECT' ? (
                          initials(title)
                        ) : room.kind === 'STUDY' ? (
                          <Hash className="h-4 w-4" />
                        ) : (
                          <Users className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`truncate text-sm font-semibold ${
                              active ? 'text-primary' : 'text-foreground'
                            }`}
                          >
                            {title}
                          </p>
                          {room.unreadCount > 0 && room.id !== roomId && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                              {room.unreadCount}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {last
                            ? `${last.sender?.id === user?.id ? 'You: ' : ''}${last.body}`
                            : room.kind === 'STUDY' && room.joinCode
                              ? `Code: ${room.joinCode}`
                              : 'No messages yet'}
                        </p>
                        {last && (
                          <p className="mt-0.5 text-[10px] text-muted-foreground/70">
                            {formatRelative(last.createdAt)}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Chat panel */}
        <div className="flex max-h-[calc(100vh-12rem)] min-h-[520px] flex-col overflow-hidden border bg-card">
          {!roomId ? (
            <EmptyState
              icon={MessagesSquare}
              title="Select a conversation"
              description="Choose a room from the list, or start a new direct chat or study room."
            />
          ) : loadingRoom || !activeRoom ? (
            <LoadingState label="Opening conversation..." />
          ) : (
            <>
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    {activeRoom.kind === 'STUDY' ? (
                      <Hash className="h-5 w-5" />
                    ) : activeRoom.kind === 'COURSE' ? (
                      <Users className="h-5 w-5" />
                    ) : (
                      <MessagesSquare className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-semibold text-foreground">{roomTitle(activeRoom)}</h2>
                      <Badge
                        tone={
                          activeRoom.kind === 'STUDY' ? 'green' : activeRoom.kind === 'COURSE' ? 'blue' : 'purple'
                        }
                      >
                        {activeRoom.kind.toLowerCase()}
                      </Badge>
                      {activeRoom.joinCode && (
                        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-muted-foreground">
                          {activeRoom.joinCode}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {activeRoom.members.length} member{activeRoom.members.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="hidden -space-x-2 sm:flex">
                    {activeRoom.members.slice(0, 4).map((member) => (
                      <div
                        key={member.id}
                        className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-card bg-primary text-[10px] font-bold text-primary-foreground"
                        title={`${member.user.name} (${member.user.role.toLowerCase()})`}
                      >
                        {initials(member.user.name)}
                      </div>
                    ))}
                  </div>
                  <Link to={`/live-session/${activeRoom.id}`}>
                    <Button size="sm" className="bg-rose-600 hover:bg-rose-700">
                      <Radio className="mr-1.5 h-4 w-4" /> Live session
                    </Button>
                  </Link>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-muted-foreground hover:text-destructive"
                    onClick={handleLeave}
                    title="Leave room"
                  >
                    <LogOut className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Messages */}
              <div className="thin-scroll flex-1 space-y-4 overflow-y-auto bg-muted/20 p-4">
                {messages.length === 0 && (
                  <div className="flex h-full flex-col items-center justify-center py-10 text-center text-muted-foreground">
                    <MessagesSquare className="mb-2 h-8 w-8 opacity-50" />
                    <p className="text-sm">No messages yet. Say hello! 👋</p>
                  </div>
                )}
                {messages.map((message) => {
                  const own = message.senderId === user?.id;
                  if (message.kind === 'SYSTEM') {
                    return (
                      <div key={message.id} className="text-center text-xs text-muted-foreground">
                        {message.body}
                      </div>
                    );
                  }
                  return (
                    <div key={message.id} className={`flex items-end gap-2 ${own ? 'justify-end' : 'justify-start'}`}>
                      {!own && (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-bold text-secondary-foreground">
                          {initials(message.sender?.name)}
                        </div>
                      )}
                      <div className={`max-w-[78%] sm:max-w-[70%] ${own ? 'items-end' : 'items-start'}`}>
                        {!own && (
                          <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            {message.sender?.name}
                            {message.sender?.role === 'MENTOR' && <Badge tone="purple">Mentor</Badge>}
                            {message.sender?.role === 'ADMIN' && <Badge tone="red">Admin</Badge>}
                          </p>
                        )}
                        <div
                          className={`rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                            own
                              ? 'rounded-br-sm bg-primary text-primary-foreground'
                              : 'rounded-bl-sm border bg-card text-foreground'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{message.body}</p>
                        </div>
                        <p
                          className={`mt-1 text-[10px] text-muted-foreground ${own ? 'text-right' : 'text-left'}`}
                        >
                          {formatTime(message.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                {typingNames.length > 0 && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="flex gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" />
                    </span>
                    {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form onSubmit={handleSend} className="flex items-center gap-2 border-t bg-card p-3">
                <Input
                  value={input}
                  onChange={(e) => handleTyping(e.target.value)}
                  placeholder={
                    isConnected ? `Message ${roomTitle(activeRoom)}...` : 'Waiting for realtime connection...'
                  }
                  disabled={!isConnected || sending}
                  maxLength={2000}
                  className="h-11 flex-1"
                  aria-label="Message"
                />
                <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={!input.trim() || sending || !isConnected}>
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
