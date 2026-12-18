import mongoose from 'mongoose';
import { ZodError } from 'zod';

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let status = error.statusCode || error.status || 500;
  let message = status === 500 ? 'Internal server error' : error.message;
  let details;

  if (error instanceof ZodError) {
    status = 400;
    message = 'Request validation failed';
    details = error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
      code: issue.code
    }));
  } else if (error instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = 'Database validation failed';
    details = Object.values(error.errors).map(({ path, message: issueMessage }) => ({
      path,
      message: issueMessage
    }));
  } else if (error.code === 11000) {
    status = 409;
    message = 'A record with that value already exists';
    details = error.keyValue;
  } else if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
    status = 401;
    message = 'Invalid or expired token';
  } else if (error.name === 'CastError') {
    status = 400;
    message = 'Invalid resource identifier';
  }

  const response = { message };
  if (details !== undefined) {
    response.details = details;
  }

  res.status(status).json(response);
}
