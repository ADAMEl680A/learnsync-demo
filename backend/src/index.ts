import express, { Application, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import dotenv from 'dotenv';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { courseRoutes } from './routes/courses.js';
import { lessonRoutes } from './routes/lessons.js';
import { quizRoutes } from './routes/quizzes.js';
import { progressRoutes } from './routes/progress.js';
import { goalsRoutes } from './routes/goals.js';
import { noteRoutes } from './routes/notes.js';
import { roomRoutes } from './routes/rooms.js';
import { mentorRoutes } from './routes/mentor.js';
import { notificationRoutes } from './routes/notifications.js';
import { adminRoutes } from './routes/admin.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { setupSocketIO } from './socket/index.js';
import logger from './lib/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '../.env') });

if (process.env.NODE_ENV === 'production') {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production');
  }
  if (process.env.SEED_DEMO === 'true') {
    execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'backend:seed'], { stdio: 'inherit', env: process.env });
  }
}

const app: Application = express();
const httpServer = createServer(app);
const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
const corsValue = process.env.CORS_ORIGIN ? corsOrigin : true;
const distDir = join(__dirname, '../../frontend/dist');
const uploadDir = process.env.UPLOAD_DIR || join(__dirname, '../../uploads');

fs.mkdirSync(uploadDir, { recursive: true });

app.use(helmet());
app.use(cors({ origin: corsValue, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(distDir));
app.use('/uploads', express.static(uploadDir));
app.get('/health', (_req: Request, res: Response) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`),
});
const upload = multer({
  storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE || '52428800') },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.pdf', '.mp4', '.webm'];
    allowed.includes(path.extname(file.originalname).toLowerCase()) ? cb(null, true) : cb(new Error('Invalid file type'));
  },
});

const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api', limiter);
app.use('/api/auth', authRoutes);
app.use('/api/users', requireAuth, userRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/goals', requireAuth, goalsRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/mentor', mentorRoutes);
app.use('/api/notifications', requireAuth, notificationRoutes);
app.use('/api/admin', requireAuth, requireRole(['ADMIN']), adminRoutes);
app.post('/api/uploads', upload.single('file'), (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({ url: `/uploads/${req.file.filename}`, filename: req.file.filename, originalName: req.file.originalname, size: req.file.size });
});

const io = new SocketIOServer(httpServer, { cors: { origin: corsValue, credentials: true } });
setupSocketIO(io, corsOrigin);
app.use((req: Request, res: Response) => {
  if (req.path === '/favicon.ico') return res.status(204).end();
  if (req.accepts('html') && !req.path.startsWith('/api/') && !req.path.startsWith('/uploads/')) {
    return res.sendFile(join(distDir, 'index.html'));
  }
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
});
app.use(errorHandler);

const PORT = Number(process.env.PORT || 4000);
httpServer.listen(PORT, '0.0.0.0', () => {
  logger.info(`Server running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  httpServer.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  httpServer.close(() => process.exit(0));
});
