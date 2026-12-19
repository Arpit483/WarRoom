import mongoose from 'mongoose';
import User from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyToken } from '../utils/jwt.js';

export const auth = asyncHandler(async (req, res, next) => {
  const match = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
  if (!match) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const payload = verifyToken(match[1]);
  if (
    typeof payload !== 'object' ||
    !payload.userId ||
    !mongoose.isValidObjectId(payload.userId)
  ) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  const user = await User.findById(payload.userId);
  if (!user) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  req.user = user;
  next();
});
