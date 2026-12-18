'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

interface SyncEventPayload {
  type: string;
  zoneId?: string;
  timestamp: string;
}

interface RealtimeContextValue {
  lastEventAt: string;
  eventTick: number;
  connectionMode: 'SSE_LOCAL' | 'SUPABASE_REALTIME' | 'POLLING';
  notifyLocalChange: (type: string, zoneId?: string) => void;
  subscribe: (listener: (ev: SyncEventPayload) => void) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  lastEventAt: '',
  eventTick: 0,
  connectionMode: 'SSE_LOCAL',
  notifyLocalChange: () => {},
  subscribe: () => () => {},
});

const CHANNEL_NAME = 'sidepark-nagpur-sync';

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const [eventTick, setEventTick] = useState(0);
  const [lastEventAt, setLastEventAt] = useState('');
  const [connectionMode, setConnectionMode] = useState<'SSE_LOCAL' | 'SUPABASE_REALTIME' | 'POLLING'>(
    'SSE_LOCAL'
  );
  const listenersRef = useRef<Set<(ev: SyncEventPayload) => void>>(new Set());
  const bcRef = useRef<BroadcastChannel | null>(null);

  const dispatch = useCallback((payload: SyncEventPayload) => {
    setLastEventAt(payload.timestamp);
    setEventTick((t) => t + 1);
    listenersRef.current.forEach((fn) => fn(payload));
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      const bc = new BroadcastChannel(CHANNEL_NAME);
      bcRef.current = bc;
      bc.onmessage = (msg) => {
        if (msg.data && typeof msg.data.type === 'string') {
          dispatch(msg.data as SyncEventPayload);
        }
      };
    }

    let es: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    try {
      es = new EventSource('/api/events');
      es.onopen = () => setConnectionMode('SSE_LOCAL');
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as SyncEventPayload;
          if (parsed.type !== 'CONNECTED') {
            dispatch(parsed);
          }
        } catch {
          // ignore malformed ping
        }
      };
      es.onerror = () => {
        setConnectionMode('POLLING');
      };
    } catch {
      setConnectionMode('POLLING');
    }

    // Gentle safety sync every 30s in case SSE reconnects
    pollTimer = setInterval(() => {
      dispatch({ type: 'HEARTBEAT_REFRESH', timestamp: new Date().toISOString() });
    }, 30000);

    return () => {
      if (es) es.close();
      if (pollTimer) clearInterval(pollTimer);
      if (bcRef.current) bcRef.current.close();
    };
  }, [dispatch]);

  const notifyLocalChange = useCallback(
    (type: string, zoneId?: string) => {
      const payload: SyncEventPayload = {
        type,
        zoneId,
        timestamp: new Date().toISOString(),
      };
      bcRef.current?.postMessage(payload);
      dispatch(payload);
    },
    [dispatch]
  );

  const subscribe = useCallback((listener: (ev: SyncEventPayload) => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  return (
    <RealtimeContext.Provider
      value={{ lastEventAt, eventTick, connectionMode, notifyLocalChange, subscribe }}
    >
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}

