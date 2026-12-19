import jwt from 'jsonwebtoken';

function getSecret() {
  const { JWT_SECRET } = process.env;
  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET is not set');
  }
  return JWT_SECRET;
}

export function signToken(userId) {
  const { JWT_EXPIRES_IN } = process.env;
  if (!JWT_EXPIRES_IN) {
    throw new Error('JWT_EXPIRES_IN is not set');
  }

  return jwt.sign({ userId: userId.toString() }, getSecret(), {
    expiresIn: JWT_EXPIRES_IN
  });
}

export function verifyToken(token) {
  return jwt.verify(token, getSecret());
}
