import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

interface AuthSocket extends Socket {
  userId?: string;
  userRole?: string;
}

interface JwtPayload {
  userId: string;
  role: string;
}

export function setupSocketIO(io: SocketIOServer, corsOrigin = 'http://localhost:5173') {
  io.engine.opts.cors = { origin: corsOrigin, credentials: true };
  const onlineCounts = new Map<string, number>();

  const presencePayload = (userId: string, role: string, online: boolean) => ({
    userId,
    role,
    online,
    lastSeenAt: new Date().toISOString(),
  });

  async function getRoomMembers(roomId: string) {
    const members = await prisma.roomMember.findMany({
      where: { roomId },
      include: {
        user: { select: { id: true, name: true, avatarUrl: true, role: true } },
      },
      orderBy: { joinedAt: 'asc' },
    });
    return members.map((m) => ({
      ...m.user,
      membershipRole: m.role,
      joinedAt: m.joinedAt,
    }));
  }

  function getCallParticipants(roomId: string) {
    const callRoom = io.sockets.adapter.rooms.get(`call:${roomId}`);
    if (!callRoom) return [];
    const participants: Array<{ userId: string; role?: string; socketId: string }> = [];
    for (const socketId of callRoom) {
      const peer = io.sockets.sockets.get(socketId) as AuthSocket | undefined;
      if (peer?.userId) {
        participants.push({ userId: peer.userId, role: peer.userRole, socketId });
      }
    }
    return participants;
  }

  io.on('connection', async (rawSocket) => {
    const socket = rawSocket as AuthSocket;

    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) {
        socket.disconnect(true);
        return;
      }

      let decoded: JwtPayload;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
      } catch {
        socket.disconnect(true);
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { id: true, role: true, isActive: true },
      });

      if (!user || !user.isActive) {
        socket.disconnect(true);
        return;
      }

      socket.userId = user.id;
      socket.userRole = user.role;

      // Personal notification room
      socket.join(`user:${user.id}`);

      // Join all chat rooms the user is a member of
      const memberships = await prisma.roomMember.findMany({
        where: { userId: user.id },
        select: { roomId: true },
      });
      for (const membership of memberships) {
        socket.join(`room:${membership.roomId}`);
      }

      onlineCounts.set(user.id, (onlineCounts.get(user.id) ?? 0) + 1);
      io.emit('presence:update', presencePayload(user.id, user.role, true));

      socket.on('room:join', async (roomId: string, ack?: (res: unknown) => void) => {
        try {
          if (!socket.userId) return;
          const membership = await prisma.roomMember.findUnique({
            where: { roomId_userId: { roomId, userId: socket.userId } },
          });
          if (!membership) {
            const result = { error: 'You are not a member of this room' };
            if (typeof ack === 'function') ack(result);
            socket.emit('room:error', result);
            return;
          }
          await prisma.roomMember.update({
            where: { id: membership.id },
            data: { lastReadAt: new Date() },
          });
          socket.join(`room:${roomId}`);
          const members = await getRoomMembers(roomId);
          io.to(`room:${roomId}`).emit('room:updated', { roomId, members });
          if (typeof ack === 'function') ack({ ok: true, members });
        } catch (error) {
          logger.error('Room join error:', error);
        }
      });

      socket.on('room:leave', (roomId: string) => {
        socket.leave(`room:${roomId}`);
      });

      socket.on(
        'message:send',
        async (
          data: { roomId: string; body: string; clientId?: string },
          ack?: (res: unknown) => void
        ) => {
          try {
            if (!socket.userId) return;
            const roomId = data?.roomId;
            const body = data?.body?.trim();
            if (!roomId || !body) {
              if (typeof ack === 'function') ack({ error: 'Message cannot be empty' });
              return;
            }

            const membership = await prisma.roomMember.findUnique({
              where: { roomId_userId: { roomId, userId: socket.userId } },
            });
            if (!membership) {
              const result = { error: 'You are not a member of this room' };
              if (typeof ack === 'function') ack(result);
              socket.emit('error', { code: 'FORBIDDEN', message: result.error });
              return;
            }

            const created = await prisma.message.create({
              data: { roomId, senderId: socket.userId, kind: 'TEXT', body },
              include: {
                sender: { select: { id: true, name: true, avatarUrl: true, role: true } },
              },
            });

            io.to(`room:${roomId}`).emit('message:new', created);
            socket.emit('message:send', {
              success: true,
              message: created,
              clientId: data.clientId,
            });
            if (typeof ack === 'function') ack({ success: true, message: created });
          } catch (error) {
            logger.error('Message send error:', error);
            if (typeof ack === 'function') ack({ error: 'Failed to send message' });
            socket.emit('error', { code: 'INTERNAL_ERROR', message: 'Failed to send message' });
          }
        }
      );

      socket.on('typing', async (data: { roomId: string; isTyping: boolean }) => {
        if (!socket.userId || !data?.roomId) return;
        const membership = await prisma.roomMember.findUnique({
          where: { roomId_userId: { roomId: data.roomId, userId: socket.userId } },
        });
        if (!membership) return;
        socket.to(`room:${data.roomId}`).emit('typing', {
          userId: socket.userId,
          isTyping: Boolean(data.isTyping),
        });
      });

      socket.on('room:read', async (roomId: string) => {
        try {
          if (!socket.userId) return;
          await prisma.roomMember.update({
            where: { roomId_userId: { roomId, userId: socket.userId } },
            data: { lastReadAt: new Date() },
          });
          socket.emit('room:read', { roomId });
        } catch (error) {
          logger.error('Room read error:', error);
        }
      });

      socket.on('call:join', async (data: { roomId: string }) => {
        try {
          if (!socket.userId || !data?.roomId) return;
          const membership = await prisma.roomMember.findUnique({
            where: { roomId_userId: { roomId: data.roomId, userId: socket.userId } },
          });
          if (!membership) return;
          socket.join(`call:${data.roomId}`);
          socket.emit('call:participants', getCallParticipants(data.roomId));
          socket.to(`call:${data.roomId}`).emit('call:user-joined', {
            userId: socket.userId,
            role: socket.userRole,
            socketId: socket.id,
          });
        } catch (error) {
          logger.error('Call join error:', error);
        }
      });

      socket.on(
        'call:signal',
        (data: { toSocketId?: string; to?: string; roomId: string; signal: unknown }) => {
          const targetId = data?.toSocketId || data?.to;
          if (!targetId) return;
          const target = io.sockets.sockets.get(targetId);
          if (target) {
            target.emit('call:signal', { from: socket.id, fromUserId: socket.userId, signal: data.signal });
          }
        }
      );

      socket.on('call:state', (data: { roomId: string; mic: boolean; cam: boolean }) => {
        if (!data?.roomId) return;
        socket.to(`call:${data.roomId}`).emit('call:state', {
          userId: socket.userId,
          socketId: socket.id,
          mic: data.mic,
          cam: data.cam,
        });
      });

      socket.on('call:leave', (roomId: string) => {
        socket.leave(`call:${roomId}`);
        socket.to(`call:${roomId}`).emit('call:user-left', {
          userId: socket.userId,
          socketId: socket.id,
        });
      });

      socket.on('wb:stroke', (data: { roomId: string; stroke: unknown }) => {
        if (!data?.roomId) return;
        socket.to(`room:${data.roomId}`).emit('wb:stroke', {
          userId: socket.userId,
          stroke: data.stroke,
        });
      });

      socket.on('wb:clear', (data: { roomId: string }) => {
        if (!data?.roomId) return;
        socket.to(`room:${data.roomId}`).emit('wb:clear', { userId: socket.userId });
      });

      socket.on('disconnect', async () => {
        if (!socket.userId) return;
        const remaining = (onlineCounts.get(socket.userId) ?? 1) - 1;
        if (remaining <= 0) {
          onlineCounts.delete(socket.userId);
          io.emit(
            'presence:update',
            presencePayload(socket.userId, socket.userRole || 'LEARNER', false)
          );
          try {
            await prisma.user.update({
              where: { id: socket.userId },
              data: { lastSeenAt: new Date() },
            });
          } catch (error) {
            logger.error('Presence update error:', error);
          }
        } else {
          onlineCounts.set(socket.userId, remaining);
        }
      });
    } catch (error) {
      logger.error('Socket connection error:', error);
      socket.disconnect(true);
    }
  });
}

