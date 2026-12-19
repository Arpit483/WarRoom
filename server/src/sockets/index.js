import { Server } from 'socket.io';
import { z } from 'zod';
import Event from '../models/Event.js';
import User from '../models/User.js';
import { findIncidentMembership } from '../utils/incidentMembership.js';
import { verifyToken } from '../utils/jwt.js';
import {
  addPresence,
  getOnlineMembers,
  removePresence,
  withIncidentPresenceLock
} from './presence.js';
import { setSocketServer } from './emitter.js';
import { getClientOrigin } from '../config/clientOrigin.js';

const joinSchema = z.object({
  incidentId: z.string().regex(/^[a-f\d]{24}$/i),
  afterEventId: z.string().regex(/^[a-f\d]{24}$/i).optional()
}).strict();

const leaveSchema = z.object({
  incidentId: z.string().regex(/^[a-f\d]{24}$/i)
}).strict();

function roomName(incidentId) {
  return `incident:${incidentId}`;
}

function leaveIncident(socket, incidentId) {
  const room = roomName(incidentId);
  const userId = socket.data.user.id;
  const wasInRoom = socket.rooms.has(room);
  socket.leave(room);
  if (wasInRoom && removePresence(incidentId, userId, socket.id)) {
    socket.to(room).emit('presence:changed', { userId, online: false });
  }
}

export function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: getClientOrigin() }
  });
  setSocketServer(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || token.length === 0) {
        return next(new Error('Authentication required'));
      }

      const payload = verifyToken(token);
      if (typeof payload !== 'object' || !payload.userId) {
        return next(new Error('Invalid or expired token'));
      }

      const user = await User.findById(payload.userId).select('name');
      if (!user) {
        return next(new Error('Invalid or expired token'));
      }

      socket.data.user = { id: user.id, name: user.name };
      next();
    } catch (error) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('incident:join', async (payload, acknowledge) => {
      const ack = typeof acknowledge === 'function' ? acknowledge : () => {};
      const parsed = joinSchema.safeParse(payload);
      if (!parsed.success) {
        return ack({ ok: false, error: 'Invalid join payload' });
      }

      try {
        const { incidentId, afterEventId } = parsed.data;
        const membership = await findIncidentMembership(incidentId, socket.data.user.id);
        if (!membership) {
          return ack({ ok: false, error: 'Incident not found' });
        }

        const cursor = afterEventId ? { _id: { $gt: afterEventId } } : null;
        const missedEvents = afterEventId
          ? await Event.find({ incidentId, ...cursor })
              .sort({ _id: 1 })
              .limit(200)
          : [];

        await withIncidentPresenceLock(incidentId, async () => {
          const currentMembership = await findIncidentMembership(
            incidentId,
            socket.data.user.id
          );
          if (!currentMembership) {
            return ack({ ok: false, error: 'Incident not found' });
          }

          const room = roomName(incidentId);
          await socket.join(room);
          const becameOnline = addPresence(incidentId, socket.data.user.id, socket.id);
          if (becameOnline) {
            socket.to(room).emit('presence:changed', {
              userId: socket.data.user.id,
              online: true
            });
          }

          ack({
            ok: true,
            onlineMembers: getOnlineMembers(incidentId),
            missedEvents
          });
        });
      } catch {
        ack({ ok: false, error: 'Unable to join incident room' });
      }
    });

    socket.on('incident:leave', (payload, acknowledge) => {
      const ack = typeof acknowledge === 'function' ? acknowledge : () => {};
      const parsed = leaveSchema.safeParse(payload);
      if (!parsed.success) {
        return ack({ ok: false, error: 'Invalid leave payload' });
      }

      leaveIncident(socket, parsed.data.incidentId);
      ack({ ok: true });
    });

    socket.on('disconnecting', () => {
      for (const room of socket.rooms) {
        if (room.startsWith('incident:')) {
          leaveIncident(socket, room.slice('incident:'.length));
        }
      }
    });
  });

  return io;
}
