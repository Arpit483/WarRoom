import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore.js';

let socket;

export function connect({ defer = false } = {}) {
  const token = useAuthStore.getState().token;
  if (!token) {
    throw new Error('You must be signed in to connect to an incident room.');
  }

  if (socket?.auth?.token === token) {
    if (!socket.connected && !defer) {
      socket.connect();
    }
    return socket;
  }

  socket?.disconnect();
  socket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
    auth: { token },
    autoConnect: false
  });
  if (!defer) {
    socket.connect();
  }
  return socket;
}

export function disconnect() {
  socket?.disconnect();
  socket = undefined;
}
