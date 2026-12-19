import { removePresence } from './presence.js';

let io;

export function setSocketServer(socketServer) {
  if (io && io !== socketServer) {
    throw new Error('Socket.io server has already been initialized');
  }
  io = socketServer;
}

export function emitToIncident(incidentId, eventName, payload) {
  if (!io) {
    return;
  }

  try {
    io.to(`incident:${incidentId}`).emit(eventName, payload);
  } catch (error) {
    console.error(`Socket emission failed for ${eventName}: ${error.message}`);
  }
}

export function removeUserFromIncident(incidentId, userId) {
  if (!io) {
    return;
  }

  try {
    const room = `incident:${incidentId}`;
    const sockets = io.sockets.adapter.rooms.get(room);
    for (const socketId of sockets || []) {
      const socket = io.sockets.sockets.get(socketId);
      if (socket?.data.user?.id === userId.toString()) {
        socket.leave(room);
        const becameOffline = removePresence(incidentId, userId, socketId);
        if (becameOffline) {
          emitToIncident(incidentId, 'presence:changed', {
            userId: userId.toString(),
            online: false
          });
        }
      }
    }
  } catch (error) {
    console.error(`Socket removal failed for incident ${incidentId}: ${error.message}`);
  }
}
