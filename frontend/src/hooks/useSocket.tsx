import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './useAuth';
import { createDemoSocket } from '../lib/demoSocket';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!userId || !token) {
      setSocket(null);
      setIsConnected(false);
      return;
    }

    // Same-origin connection (proxied by Vite in development)
    const production = (import.meta as ImportMeta & { env?: { PROD?: boolean } }).env?.PROD;
    if (production) {
      const demoSocket = createDemoSocket() as unknown as Socket;
      setSocket(demoSocket);
      setIsConnected(true);
      return () => {
        demoSocket.removeAllListeners();
        demoSocket.disconnect();
        setSocket(null);
        setIsConnected(false);
      };
    }

    const socketUrl = (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_API_URL
      || (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_SOCKET_URL
      || undefined;
    const socketInstance = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socketInstance.on('connect', () => {
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    socketInstance.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
      setIsConnected(false);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.removeAllListeners();
      socketInstance.disconnect();
      setSocket(null);
      setIsConnected(false);
    };
  }, [userId]);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
