const presenceByIncident = new Map();
const incidentLocks = new Map();

function getRoomMap(incidentId, create = false) {
  const key = incidentId.toString();
  let roomPresence = presenceByIncident.get(key);
  if (!roomPresence && create) {
    roomPresence = new Map();
    presenceByIncident.set(key, roomPresence);
  }
  return roomPresence;
}

function getUserSocketSet(incidentId, userId, create = false) {
  const roomPresence = getRoomMap(incidentId, create);
  if (!roomPresence) {
    return undefined;
  }

  let sockets = roomPresence.get(userId.toString());
  if (!sockets && create) {
    sockets = new Set();
    roomPresence.set(userId.toString(), sockets);
  }
  return sockets;
}

export function addPresence(incidentId, userId, socketId) {
  const sockets = getUserSocketSet(incidentId, userId, true);
  const wasOnline = sockets.size > 0;
  sockets.add(socketId);
  return !wasOnline;
}

export function removePresence(incidentId, userId, socketId) {
  const roomPresence = getRoomMap(incidentId);
  const sockets = getUserSocketSet(incidentId, userId);
  if (!roomPresence || !sockets) {
    return false;
  }

  sockets.delete(socketId);
  if (sockets.size > 0) {
    return false;
  }

  roomPresence.delete(userId.toString());
  if (roomPresence.size === 0) {
    presenceByIncident.delete(incidentId.toString());
  }
  return true;
}

export function getOnlineMembers(incidentId) {
  const roomPresence = getRoomMap(incidentId);
  return roomPresence ? [...roomPresence.keys()] : [];
}

export function getSocketIds(incidentId, userId) {
  return [...(getUserSocketSet(incidentId, userId) || [])];
}

export async function withIncidentPresenceLock(incidentId, operation) {
  const key = incidentId.toString();
  const previous = incidentLocks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => current);
  incidentLocks.set(key, tail);

  await previous;
  try {
    return await operation();
  } finally {
    release();
    if (incidentLocks.get(key) === tail) {
      incidentLocks.delete(key);
    }
  }
}

// This in-memory map is local to one server; multiple instances need the Redis adapter.
