import bcrypt from 'bcryptjs';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signToken } from '../utils/jwt.js';
import User from '../models/User.js';

const SALT_ROUNDS = 12;
const INVALID_CREDENTIALS = 'Invalid email or password';

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export const register = asyncHandler(async (req, res) => {
  const passwordHash = await bcrypt.hash(req.body.password, SALT_ROUNDS);
  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    passwordHash
  });

  res.status(201).json({
    token: signToken(user.id),
    user: publicUser(user)
  });
});

export const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
    return res.status(401).json({ message: INVALID_CREDENTIALS });
  }

  res.status(200).json({
    token: signToken(user.id),
    user: publicUser(user)
  });
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  res.status(200).json({ user: publicUser(req.user) });
});
