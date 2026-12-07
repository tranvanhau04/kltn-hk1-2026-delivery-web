import { io, Socket } from 'socket.io-client';

export interface DriverLocationUpdate {
  driverId: string;
  fullName: string;
  latitude: number;
  longitude: number;
  batteryLevel?: number | null;
  shiftId?: string | null;
  timestamp?: string | Date;
  trackingLogId?: string;
  vehicleType?: string;
}

type LocationCallback = (data: DriverLocationUpdate) => void;

let socket: Socket | null = null;
const listeners = new Set<LocationCallback>();

/**
 * Determine WebSocket server URL
 * Prefers NEXT_PUBLIC_SOCKET_URL if configured, otherwise trims '/api' suffix from NEXT_PUBLIC_API_URL,
 * falling back to http://localhost:3001 for local development.
 */
export function getSocketUrl(): string {
  const socketEnv = process.env.NEXT_PUBLIC_SOCKET_URL?.trim();
  if (socketEnv) {
    return socketEnv.replace(/\/+$/, '');
  }
  const apiEnv = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (apiEnv) {
    return apiEnv.replace(/\/api\/?$/, '').replace(/\/+$/, '');
  }
  return 'http://localhost:3001';
}

/**
 * Connect to backend Socket.io gateway with auth token
 */
export function connectSocket(token: string): Socket {
  if (socket && (socket.connected || socket.active)) {
    return socket;
  }

  if (socket) {
    socket.disconnect();
  }

  const url = getSocketUrl();
  socket = io(url, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 2000,
  });

  socket.on('connect', () => {
    console.log('[SocketClient] Connected to backend gateway, socket ID:', socket?.id);
  });

  socket.on('disconnect', (reason: string) => {
    console.log('[SocketClient] Disconnected from backend gateway:', reason);
  });

  socket.on('connect_error', (error: Error) => {
    console.error('[SocketClient] Connection error:', error.message);
  });

  // Re-attach any registered listeners
  listeners.forEach((callback) => {
    socket?.on('driver_location_updated', callback);
  });

  return socket;
}

/**
 * Disconnect socket and clean up
 */
export function disconnectSocket(): void {
  if (socket) {
    listeners.forEach((callback) => {
      socket?.off('driver_location_updated', callback);
    });
    socket.disconnect();
    socket = null;
  }
}

/**
 * Subscribe to driver_location_updated events broadcasted from backend
 */
export function onDriverLocationUpdated(callback: LocationCallback): () => void {
  listeners.add(callback);

  if (socket) {
    socket.on('driver_location_updated', callback);
  }

  return () => {
    listeners.delete(callback);
    socket?.off('driver_location_updated', callback);
  };
}

export function getSocket(): Socket | null {
  return socket;
}

export const socketClient = {
  connectSocket,
  disconnectSocket,
  onDriverLocationUpdated,
  getSocket,
  getSocketUrl,
};

export default socketClient;
