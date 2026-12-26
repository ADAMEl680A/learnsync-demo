import { Request, Response, NextFunction } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../lib/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function setupUploads(req: Request, res: Response, next: NextFunction) {
  // Ensure upload directory exists
  const uploadDir = path.join(__dirname, '../../uploads');

  fs.mkdir(uploadDir, { recursive: true })
    .then(() => next())
    .catch((error) => {
      logger.error('Upload directory setup error:', error);
      return res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to setup upload directory',
        },
      });
    });
}
