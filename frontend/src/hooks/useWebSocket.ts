import { useEffect, useRef } from 'react';
import { useStore } from '@/store/useStore';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000/ws/telemetry";

export const useWebSocket = () => {
  const {
    setIsConnected, setTelemetry, setRul,
    setRulHistory, setFaultMode, setStatistics, setActiveModel, setFault
  } = useStore();
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    wsRef.current = new WebSocket(WS_URL);

    wsRef.current.onopen = () => {
      setIsConnected(true);
      if (reconnectTimeout.current) clearTimeout(reconnectTimeout.current);
    };

    wsRef.current.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.telemetry) setTelemetry(data.telemetry);
        if (data.rul !== undefined) setRul(data.rul);
        if (data.rul_history) setRulHistory(data.rul_history);
        if (data.fault_mode !== undefined) setFaultMode(data.fault_mode);
        if (data.statistics) setStatistics(data.statistics);
        if (data.active_model) setActiveModel(data.active_model);
        if (data.fault !== undefined) setFault(data.fault);
      } catch (err) {
        console.error("WS parse error:", err);
      }
    };

    wsRef.current.onclose = () => {
      setIsConnected(false);
      reconnectTimeout.current = setTimeout(() => connect(), 2000);
    };

    wsRef.current.onerror = () => {
      wsRef.current?.close();
    };
  };

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimeout.current) clearTimeout(reconnectTimeout.current);
      wsRef.current?.close();
    };
  }, []);

  return wsRef.current;
};
