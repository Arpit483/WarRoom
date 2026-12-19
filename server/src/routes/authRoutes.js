import { Router } from 'express';
import { z } from 'zod';
import { getCurrentUser, login, register } from '../controllers/authController.js';
import { auth } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/authRateLimiter.js';
import { validate } from '../middleware/validate.js';

const passwordSchema = z
  .string()
  .min(8)
  .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, {
    message: 'Password must be at most 72 bytes'
  });

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: passwordSchema
});

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: passwordSchema
});

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), register);
router.post('/login', authRateLimiter, validate(loginSchema), login);
router.get('/me', auth, getCurrentUser);

export default router;
