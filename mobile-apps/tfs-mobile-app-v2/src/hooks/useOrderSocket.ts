import { useEffect, useRef } from 'react';
import { connectSocket, joinOrderRoom } from '@/lib/socket';
import api from '@/lib/api';

interface ItemScannedPayload {
  orderId: string;
  scanKey: string;
  sku: string;
  productId: string;
  name: string;
  itemIndex: number;
  order: any;
  status: string;
}

export function useOrderSocket(
  orderId: string,
  onUpdate: (order: any) => void,
  onItemScanned?: (payload: ItemScannedPayload) => void,
) {
  const onUpdateRef = useRef(onUpdate);
  const onItemScanRef = useRef(onItemScanned);
  onUpdateRef.current = onUpdate;
  onItemScanRef.current = onItemScanned;

  useEffect(() => {
    if (!orderId) return;

    const fetchCurrentState = () => {
      api
        .get(`/api/orders/${orderId}`)
        .then((res) => onUpdateRef.current(res.data.order))
        .catch(() => {});
    };

    // 1. Fetch immediately so the screen has data right away
    fetchCurrentState();

    // 2. Connect socket
    const socket = connectSocket();

    const handleOrderUpdate = (payload: any) => {
      console.log(`[Socket] order:updated -> ${payload.status}`);
      onUpdateRef.current(payload.order);
    };
    const handleItemScanned = (payload: ItemScannedPayload) => {
      console.log(`[Socket] item:scanned -> ${payload.name}`);
      if (onItemScanRef.current) onItemScanRef.current(payload);
      else onUpdateRef.current(payload.order);
    };
    // On (re)connect: rejoin the room AND re-fetch to catch anything missed while disconnected
    const handleConnect = () => {
      joinOrderRoom(orderId);
      fetchCurrentState();
    };

    socket.on('order:updated', handleOrderUpdate);
    socket.on('item:scanned', handleItemScanned);
    socket.on('connect', handleConnect);

    if (socket.connected) joinOrderRoom(orderId);

    return () => {
      socket.off('order:updated', handleOrderUpdate);
      socket.off('item:scanned', handleItemScanned);
      socket.off('connect', handleConnect);
    };
  }, [orderId]);
}
