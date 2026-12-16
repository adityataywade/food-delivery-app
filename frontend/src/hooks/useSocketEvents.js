import { useEffect, useRef } from "react";
import {
  subscribeSocketEvent,
  subscribeSocketReconnect,
} from "../socket/socketClient";

/**
 * Registers Socket.IO listeners and reconnect recovery callbacks cleanly,
 * keeping latest handler closures without re-subscribing on every render.
 */
export function useSocketEvents(
  eventHandlers = {},
  { enabled = true, onReconnect = null } = {}
) {
  const handlersRef = useRef(eventHandlers);
  const reconnectRef = useRef(onReconnect);

  useEffect(() => {
    handlersRef.current = eventHandlers;
    reconnectRef.current = onReconnect;
  });

  const eventKeys = Object.keys(eventHandlers).sort().join("|");

  useEffect(() => {
    if (!enabled) return undefined;

    const cleanups = [];
    const keys = eventKeys ? eventKeys.split("|") : [];

    for (const eventName of keys) {
      cleanups.push(
        subscribeSocketEvent(eventName, (payload) => {
          const fn = handlersRef.current?.[eventName];
          if (typeof fn === "function") {
            fn(payload);
          }
        })
      );
    }

    cleanups.push(
      subscribeSocketReconnect(() => {
        if (typeof reconnectRef.current === "function") {
          reconnectRef.current();
        }
      })
    );

    return () => {
      for (const off of cleanups) {
        off();
      }
    };
  }, [enabled, eventKeys]);
}
