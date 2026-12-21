// Customer app socket (same server as lib/api.ts).
import { io, Socket } from 'socket.io-client';
import { API_URL } from '@/lib/constants';

let socket: Socket | null = null;

export function getSocket(): Socket | null {
  return socket;
}

export function connectSocket(): Socket {
  if (socket?.connected) return socket;
  if (socket) return socket; // already created and (re)connecting

  socket = io(API_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on('connect', () => console.log('[Socket] Customer connected:', socket?.id));
  socket.on('disconnect', (reason) => console.log('[Socket] Customer disconnected:', reason));
  socket.on('connect_error', (err) => console.warn('[Socket] Customer connect error:', err.message));

  return socket;
}

export function joinOrderRoom(orderId: string) {
  connectSocket().emit('join:order', { orderId });
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
