import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { prisma } from '../lib/prisma.js';
import logger from '../lib/logger.js';

const router = Router();

// Create direct chat schema
const createDirectChatSchema = z.object({
  userId: z.string().min(1),
});

// Create study room schema
const createStudyRoomSchema = z.object({
  name: z.string().min(5).max(100),
  joinCode: z.string().length(6).optional(),
});

// Create direct chat (users create direct chats with each other)
router.post('/direct', requireAuth, async (req, res) => {
  try {
    const validated = createDirectChatSchema.parse(req.body);

    // Check if target user exists
    const targetUser = await prisma.user.findUnique({
      where: { id: validated.userId },
      select: { id: true, name: true },
    });

    if (!targetUser) {
      return res.status(404).json({
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found',
        },
      });
    }

    // Generate a stable direct key regardless of who starts the conversation
    const directKey = Buffer.from([req.userId!, validated.userId].sort().join(':')).toString('base64');

    // Find or create room
    const room = await prisma.room.upsert({
      where: { directKey },
      update: {},
      create: {
        kind: 'DIRECT',
        directKey,
        createdById: req.userId!,
      },
    });

    // Add both users to room (idempotent)
    for (const memberId of [req.userId!, validated.userId]) {
      await prisma.roomMember.upsert({
        where: { roomId_userId: { roomId: room.id, userId: memberId } },
        update: {},
        create: { roomId: room.id, userId: memberId, role: 'member' },
      });
    }

    res.status(201).json({ room });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: error.errors,
        },
      });
    }

    logger.error('Create direct chat error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create direct chat',
      },
    });
  }
});

// Create study room
router.post('/study', requireAuth, async (req, res) => {
  try {
    const validated = createStudyRoomSchema.parse(req.body);

    // Generate join code
    const joinCode = validated.joinCode || Math.random().toString(36).substring(2, 8).toUpperCase();

    // Check if join code already exists
    const existing = await prisma.room.findUnique({
      where: { joinCode },
    });

    if (existing) {
      return res.status(400).json({
        error: {
          code: 'JOIN_CODE_EXISTS',
          message: 'Join code already exists',
        },
      });
    }

    const room = await prisma.room.create({
      data: {
        kind: 'STUDY',
        name: validated.name,
        joinCode,
        createdById: req.userId!,
      },
    });

    // Add creator to room
    await prisma.roomMember.create({
      data: {
        roomId: room.id,
        userId: req.userId!,
        role: 'admin',
      },
    });

    res.status(201).json({ room });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: error.errors,
        },
      });
    }

    logger.error('Create study room error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to create study room',
      },
    });
  }
});

// Join room with code
router.post('/join', requireAuth, async (req, res) => {
  try {
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Join code is required',
        },
      });
    }

    // Find room by join code
    const room = await prisma.room.findUnique({
      where: { joinCode: code.toUpperCase() },
    });

    if (!room) {
      return res.status(404).json({
        error: {
          code: 'ROOM_NOT_FOUND',
          message: 'Room not found',
        },
      });
    }

    // Check if user is already a member
    const existing = await prisma.roomMember.findUnique({
      where: {
        roomId_userId: {
          roomId: room.id,
          userId: req.userId!,
        },
      },
    });

    if (existing) {
      return res.status(400).json({
        error: {
          code: 'ALREADY_MEMBER',
          message: 'You are already a member of this room',
        },
      });
    }

    // Add user to room
    await prisma.roomMember.create({
      data: {
        roomId: room.id,
        userId: req.userId!,
        role: 'member',
      },
    });

    res.json({ message: 'Successfully joined room' });
  } catch (error) {
    logger.error('Join room error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to join room',
      },
    });
  }
});

// Leave room
router.post('/:id/leave', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.roomMember.deleteMany({
      where: {
        roomId: id,
        userId: req.userId!,
      },
    });

    res.json({ message: 'Successfully left room' });
  } catch (error) {
    logger.error('Leave room error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to leave room',
      },
    });
  }
});

// Get rooms (mine, with last message and unread count)
router.get('/', requireAuth, async (req, res) => {
  try {
    const { mine } = req.query;

    const where: any = {};

    if (mine === 'true') {
      where.members = { some: { userId: req.userId! } };
    }

    const rooms = await prisma.room.findMany({
      where,
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                role: true,
              },
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Add unread count and last message to each room
    const roomsWithMeta = await Promise.all(
      rooms.map(async (room) => {
        const ownMembership = room.members.find((member) => member.userId === req.userId);
        const unreadCount = ownMembership
          ? await prisma.message.count({
              where: {
                roomId: room.id,
                senderId: { not: req.userId! },
                createdAt: { gt: ownMembership.lastReadAt ?? new Date(0) },
              },
            })
          : 0;

        const lastMessage = room.messages[0];

        return {
          ...room,
          lastMessage,
          unreadCount,
        };
      })
    );

    res.json({ rooms: roomsWithMeta });
  } catch (error) {
    logger.error('Get rooms error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get rooms',
      },
    });
  }
});

// Get room by ID
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const room = await prisma.room.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                bio: true,
                avatarUrl: true,
                role: true,
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!room) {
      return res.status(404).json({
        error: {
          code: 'ROOM_NOT_FOUND',
          message: 'Room not found',
        },
      });
    }

    res.json({ room });
  } catch (error) {
    logger.error('Get room error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get room',
      },
    });
  }
});

// Get room messages
router.get('/:id/messages', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { before, limit = 50 } = req.query;

    // Check if user is a member
    const membership = await prisma.roomMember.findUnique({
      where: {
        roomId_userId: {
          roomId: id,
          userId: req.userId!,
        },
      },
    });

    if (!membership) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You are not a member of this room',
        },
      });
    }

    const where: any = { roomId: id };

    if (before) {
      where.createdAt = { lt: before };
    }

    const messages = await prisma.message.findMany({
      where,
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit as string),
    });

    // Reverse to get chronological order
    messages.reverse();

    res.json({ messages });
  } catch (error) {
    logger.error('Get messages error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get messages',
      },
    });
  }
});

// Mark room as read
router.post('/:id/read', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.roomMember.update({
      where: {
        roomId_userId: {
          roomId: id,
          userId: req.userId!,
        },
      },
      data: { lastReadAt: new Date() },
    });

    res.json({ message: 'Room marked as read' });
  } catch (error) {
    logger.error('Mark room read error:', error);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to mark room as read',
      },
    });
  }
});

export { router as roomRoutes };
