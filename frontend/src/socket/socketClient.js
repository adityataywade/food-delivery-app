import { io } from "socket.io-client";
import { API_BASE_URL } from "../api/client";

let socketInstance = null;
let shouldBeConnected = false;
let hasConnectedOnce = false;

const activeOrderRooms = new Map();
const activeReviewRooms = new Map();
const reconnectSubscribers = new Set();

function ensureSocket() {
  if (socketInstance) {
    return socketInstance;
  }

  socketInstance = io(API_BASE_URL, {
    withCredentials: true,
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    transports: ["websocket", "polling"],
  });

  socketInstance.on("connect", () => {
    for (const orderId of activeOrderRooms.keys()) {
      socketInstance.emit("order:join", orderId);
    }
    for (const restaurantId of activeReviewRooms.keys()) {
      socketInstance.emit("restaurant:reviews:join", restaurantId);
    }

    if (hasConnectedOnce) {
      for (const callback of reconnectSubscribers) {
        try {
          callback();
        } catch {
          // Non-fatal subscriber error
        }
      }
    } else {
      hasConnectedOnce = true;
    }
  });

  return socketInstance;
}

export function connectSocket() {
  shouldBeConnected = true;
  const socket = ensureSocket();
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectSocket() {
  shouldBeConnected = false;
  hasConnectedOnce = false;
  if (socketInstance) {
    socketInstance.disconnect();
  }
}

export function isSocketIntendedConnected() {
  return shouldBeConnected;
}

export function subscribeSocketEvent(eventName, handler) {
  if (!eventName || typeof handler !== "function") {
    return () => {};
  }
  const socket = ensureSocket();
  socket.on(eventName, handler);
  return () => {
    socket.off(eventName, handler);
  };
}

export function subscribeSocketReconnect(callback) {
  if (typeof callback !== "function") {
    return () => {};
  }
  ensureSocket();
  reconnectSubscribers.add(callback);
  return () => {
    reconnectSubscribers.delete(callback);
  };
}

export function joinOrderRoom(orderId) {
  if (!orderId || typeof orderId !== "string") {
    return () => {};
  }
  const normalized = orderId.trim();
  if (!normalized) return () => {};

  const socket = ensureSocket();
  const prevCount = activeOrderRooms.get(normalized) || 0;
  activeOrderRooms.set(normalized, prevCount + 1);

  if (prevCount === 0 && socket.connected) {
    socket.emit("order:join", normalized);
  }

  return () => {
    const current = activeOrderRooms.get(normalized) || 0;
    if (current <= 1) {
      activeOrderRooms.delete(normalized);
      if (socket.connected) {
        socket.emit("order:leave", normalized);
      }
    } else {
      activeOrderRooms.set(normalized, current - 1);
    }
  };
}

export function joinRestaurantReviewsRoom(restaurantId) {
  if (!restaurantId || typeof restaurantId !== "string") {
    return () => {};
  }
  const normalized = restaurantId.trim();
  if (!normalized) return () => {};

  const socket = ensureSocket();
  const prevCount = activeReviewRooms.get(normalized) || 0;
  activeReviewRooms.set(normalized, prevCount + 1);

  if (prevCount === 0 && socket.connected) {
    socket.emit("restaurant:reviews:join", normalized);
  }

  return () => {
    const current = activeReviewRooms.get(normalized) || 0;
    if (current <= 1) {
      activeReviewRooms.delete(normalized);
      if (socket.connected) {
        socket.emit("restaurant:reviews:leave", normalized);
      }
    } else {
      activeReviewRooms.set(normalized, current - 1);
    }
  };
}

export function getSocketClientInstance() {
  return ensureSocket();
}
