import { useEffect, useState, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

interface SocketEventData {
    qr: string;
    timestamp?: string;
    roomId?: string;
    consumedToken?: string;
    manual?: boolean;
}

interface RoomEventData {
    roomId: string;
    message: string;
}

/**
 * @param kioskToken  set on a paired counter screen (no staff sign-in): the
 *                    server lets it join only its own session's room.
 */
export const useSocket = (kioskToken?: string | null) => {
    const [socket, setSocket] = useState<Socket | null>(null);
    /** Counter screen only: the server no longer accepts this screen's pairing. */
    const [kioskRejected, setKioskRejected] = useState(false);
    const [qr, setQr] = useState<string>('');
    const [isConnected, setIsConnected] = useState(false);
    const [currentRoom, setCurrentRoom] = useState<string | null>(null);
    const currentRoomRef = useRef<string | null>(null);

    useEffect(() => {
        const backendUrl = import.meta.env.VITE_CLINIC_BACKEND_URL;
        console.log('[SOCKET] connecting to', backendUrl);

        const newSocket = io(backendUrl, {
            // Polling first, then upgrade — live proxies often break raw websocket-only
            transports: ['polling', 'websocket'],
            // A counter screen authenticates with its pairing secret, not cookies
            withCredentials: !kioskToken,
            ...(kioskToken ? { auth: { kioskToken } } : {}),
        });

        newSocket.on('connect', () => {
            console.log('[SOCKET] connected', newSocket.id);
            setIsConnected(true);
        });

        newSocket.on('disconnect', (reason) => {
            console.warn('[SOCKET] disconnected', reason);
            setIsConnected(false);
            setCurrentRoom(null);
            currentRoomRef.current = null;
        });

        newSocket.on('connect_error', (err) => {
            console.error('[SOCKET] connect_error', err.message, { backendUrl });
            if (err.message === 'KIOSK_INVALID') {
                setKioskRejected(true);
                newSocket.close(); // stop reconnecting with a dead pairing
            }
        });

        newSocket.on('KIOSK_REVOKED', () => {
            setKioskRejected(true);
        });

        newSocket.on('NEW_QR', (data: SocketEventData) => {
            console.log('📡 [FRONTEND] Received NEW_QR event:', {
                roomId: data.roomId,
                currentRoom: currentRoomRef.current,
                hasQR: !!data.qr,
                qrValue: data.qr
            });

            // Update QR ONLY if roomId matches current room (room-based targeting)
            if (data.roomId && data.roomId === currentRoomRef.current) {
                console.log('✅ [FRONTEND] Updating QR from socket event - room match, setting QR to:', data.qr);
                setQr(data.qr);
            } else {
                console.log('❌ [FRONTEND] Ignoring QR update - room mismatch or no roomId');
            }
        });

        newSocket.on('ROOM_JOINED', (data: RoomEventData) => {
            setCurrentRoom(data.roomId);
            currentRoomRef.current = data.roomId;
        });

        newSocket.on('ROOM_LEFT', (data: RoomEventData) => {
            if (currentRoomRef.current === data.roomId) {
                setCurrentRoom(null);
                currentRoomRef.current = null;
            }
        });

        newSocket.on('DEVICE_AVAILABLE', (data: { deviceId: string }) => {
            console.log('📡 [FRONTEND] Device available event received:', data.deviceId);
            // This event will be handled by components that need to clear device-doctor mapping
        });

        setSocket(newSocket);

        return () => {
            newSocket.close();
        };
    }, [kioskToken]);

    const joinRoom = useCallback((roomId: string) => {
        if (socket && isConnected) {
            socket.emit('JOIN_ROOM', { roomId });
        }
    }, [socket, isConnected]);

    const joinDeviceDoctorRoom = useCallback((deviceId: string, doctorId: string) => {
        if (socket && isConnected) {
            const uniqueId = Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            const roomId = `device_${deviceId}_doctor_${doctorId}_screen_${uniqueId}`;
            socket.emit('JOIN_ROOM', { roomId });
        } else {
            console.warn('[SOCKET] joinDeviceDoctorRoom skipped — not connected', {
                hasSocket: !!socket,
                isConnected,
            });
        }
    }, [socket, isConnected]);

    const leaveRoom = useCallback((roomId: string) => {
        if (socket && isConnected) {
            socket.emit('LEAVE_ROOM', { roomId });
        }
    }, [socket, isConnected]);

    return {
        socket,
        kioskRejected,
        qr,
        isConnected,
        currentRoom,
        joinRoom,
        joinDeviceDoctorRoom,
        leaveRoom,
    };
};
