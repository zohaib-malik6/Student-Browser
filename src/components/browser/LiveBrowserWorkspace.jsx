"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const STATUS_STYLES = {
  CONNECTED: {
    label: "Live Stream Connected",
    dot: "bg-emerald-500 animate-pulse",
    badge:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  },
  CONNECTING: {
    label: "Connecting Stream...",
    dot: "bg-amber-500 animate-pulse",
    badge:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  RECONNECTING: {
    label: "Reconnecting...",
    dot: "bg-amber-500 animate-pulse",
    badge:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  DISCONNECTED: {
    label: "Stream Disconnected",
    dot: "bg-rose-500",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  },
  EXPIRED: {
    label: "Session Expired",
    dot: "bg-amber-600",
    badge:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  STOPPED: {
    label: "Session Stopped",
    dot: "bg-slate-500",
    badge:
      "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25",
  },
  REVOKED: {
    label: "Access Revoked",
    dot: "bg-rose-600",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  },
  FAILED: {
    label: "Browser Error",
    dot: "bg-rose-600",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  },
};

const PREVENTED_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  "Backspace",
  " ",
]);

const TERMINAL_STATES = ["STOPPED", "EXPIRED", "FAILED"];
const STREAM_TERMINAL_STATES = ["EXPIRED", "STOPPED", "REVOKED", "FAILED"];

function computeResponsiveViewport(
  containerWidth,
  containerHeight,
  isFullscreen,
) {
  const w = Math.max(320, Math.round(containerWidth || 1280));
  const h = Math.max(420, Math.round(containerHeight || 800));
  const screenW =
    typeof window !== "undefined" ? window.innerWidth : containerWidth;

  // Mobile device (< 640px): native mobile viewport so GOV.UK renders in mobile mode
  if (screenW < 640) {
    const targetW = Math.max(360, Math.min(430, w));
    if (isFullscreen) {
      const ratio = h / Math.max(1, w);
      const targetH = Math.max(540, Math.min(920, Math.round(targetW * ratio)));
      return { width: targetW, height: targetH };
    }
    return { width: targetW, height: 520 };
  }

  // Tablet device (640px - 1023px): responsive tablet viewport
  if (screenW < 1024) {
    const targetW = Math.max(640, Math.min(820, w));
    if (isFullscreen) {
      const ratio = h / Math.max(1, w);
      const targetH = Math.max(
        600,
        Math.min(1024, Math.round(targetW * ratio)),
      );
      return { width: targetW, height: targetH };
    }
    return { width: 768, height: 540 };
  }

  // PC / Desktop (>= 1024px): full PC desktop mode
  if (isFullscreen) {
    const targetW = Math.max(1280, Math.min(1366, w));
    const ratio = h / Math.max(1, w);
    const targetH = Math.max(760, Math.min(900, Math.round(targetW * ratio)));
    return { width: targetW, height: targetH };
  }

  return { width: 1280, height: 800 };
}

export default function LiveBrowserWorkspace({
  session,
  role = "VIEWER",
  canControl,
  streamTicket,
  workerWsUrl,
  onRequestFreshTicket,
  onStopSession,
  onSessionStateChange,
  onBackToList,
}) {
  const isOwner = role === "OWNER";
  const hasControl =
    typeof canControl === "boolean" ? canControl : isOwner || role === "EDITOR";

  const workspaceRef = useRef(null);
  const canvasContainerRef = useRef(null);
  const canvasRef = useRef(null);
  const pasteInputRef = useRef(null);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const clientPingTimerRef = useRef(null);
  const viewportSyncTimerRef = useRef(null);
  const lastMoveSentRef = useRef(0);
  const manualCloseRef = useRef(false);
  const viewportRef = useRef({ width: 1280, height: 800 });
  const lastSentViewportRef = useRef({ width: 0, height: 0 });
  const isFullscreenRef = useRef(false);
  const streamStateRef = useRef("CONNECTING");
  const onRequestFreshTicketRef = useRef(onRequestFreshTicket);
  const onSessionStateChangeRef = useRef(onSessionStateChange);
  const wheelAccumRef = useRef({
    deltaX: 0,
    deltaY: 0,
    x: 0,
    y: 0,
    rafId: null,
  });

  const [ticket, setTicket] = useState(streamTicket || "");
  const [streamState, setStreamState] = useState("CONNECTING");
  const [currentUrl, setCurrentUrl] = useState(
    session?.currentUrl ||
      session?.targetUrl ||
      "https://www.gov.uk/book-driving-test",
  );
  const [pageTitle, setPageTitle] = useState(
    session?.pageTitle || "GOV.UK — Authorised Portal",
  );
  const [statusNotice, setStatusNotice] = useState("");
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [connectedParticipants, setConnectedParticipants] = useState([]);
  const [pasteText, setPasteText] = useState("");
  const [stopping, setStopping] = useState(false);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    onRequestFreshTicketRef.current = onRequestFreshTicket;
  }, [onRequestFreshTicket]);

  useEffect(() => {
    onSessionStateChangeRef.current = onSessionStateChange;
  }, [onSessionStateChange]);

  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  useEffect(() => {
    isFullscreenRef.current = isFullscreen;
  }, [isFullscreen]);

  useEffect(() => {
    streamStateRef.current = streamState;
  }, [streamState]);

  useEffect(() => {
    if (streamTicket) {
      setTicket(streamTicket);
    }
  }, [streamTicket]);

  const sendControlInput = useCallback(
    (payload) => {
      if (!hasControl) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: "input", ...payload }));
    },
    [hasControl],
  );

  // Sync remote browser viewport to match current device (Mobile / Tablet / PC) & Fullscreen state
  const syncDeviceViewport = useCallback(
    (force = false) => {
      if (!hasControl) return;
      const container = canvasContainerRef.current;
      const ws = wsRef.current;
      if (!container || !ws || ws.readyState !== WebSocket.OPEN) return;

      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const next = computeResponsiveViewport(
        rect.width,
        rect.height,
        isFullscreenRef.current,
      );

      const prev = lastSentViewportRef.current;
      if (
        !force &&
        Math.abs(next.width - prev.width) < 8 &&
        Math.abs(next.height - prev.height) < 8
      ) {
        return;
      }

      lastSentViewportRef.current = next;
      viewportRef.current = next;
      setViewport(next);
      sendControlInput({
        action: "viewport",
        width: next.width,
        height: next.height,
      });
    },
    [hasControl, sendControlInput],
  );

  // Re-sync viewport whenever fullscreen changes or container/window resizes
  useEffect(() => {
    if (!hasControl) return;

    const scheduleSync = (delay = 180) => {
      if (viewportSyncTimerRef.current) {
        clearTimeout(viewportSyncTimerRef.current);
      }
      viewportSyncTimerRef.current = setTimeout(() => {
        syncDeviceViewport(false);
      }, delay);
    };

    scheduleSync(80);

    const container = canvasContainerRef.current;
    let observer = null;
    if (container && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => scheduleSync(220));
      observer.observe(container);
    }

    const handleResize = () => scheduleSync(220);
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    return () => {
      if (viewportSyncTimerRef.current) {
        clearTimeout(viewportSyncTimerRef.current);
      }
      if (observer) observer.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [isFullscreen, hasControl, syncDeviceViewport]);

  // Sync native browser Fullscreen API state & lock body scroll only while in Full Screen
  useEffect(() => {
    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        setTimeout(() => canvasRef.current?.focus(), 50);
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscFallback = (e) => {
      if (e.key === "Escape" && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", handleEscFallback);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleEscFallback);
    };
  }, [isFullscreen]);

  const toggleFullscreen = async () => {
    const el = workspaceRef.current;
    if (!el) return;

    try {
      if (!isFullscreen) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        }
        setIsFullscreen(true);
        setTimeout(() => canvasRef.current?.focus(), 60);
      } else {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
      setTimeout(() => canvasRef.current?.focus(), 60);
    }
  };

  // Stable frame renderer using viewportRef so WebSocket effect never re-triggers
  const renderFrame = useCallback((base64Jpeg) => {
    const canvas = canvasRef.current;
    if (!canvas || !base64Jpeg) return;

    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const targetW = img.naturalWidth || viewportRef.current.width;
      const targetH = img.naturalHeight || viewportRef.current.height;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setHasFirstFrame(true);
    };
    img.src = `data:image/jpeg;base64,${base64Jpeg}`;
  }, []);

  // React to external terminal session updates without tearing down active streams on normal updates
  useEffect(() => {
    if (session?.status && TERMINAL_STATES.includes(session.status)) {
      manualCloseRef.current = true;
      setStreamState(session.status);
      setStatusNotice(
        session.statusReason ||
          `This session is ${session.status.toLowerCase()}.`,
      );
      if (wsRef.current && wsRef.current.readyState <= 1) {
        wsRef.current.close(1000, "Session ended");
      }
    }
  }, [session?.status, session?.statusReason]);

  // Manage WebSocket lifecycle cleanly without re-render disconnect loops
  useEffect(() => {
    if (!session?.sessionId || !workerWsUrl || !ticket) return;
    if (TERMINAL_STATES.includes(session?.status)) return;

    manualCloseRef.current = false;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    const cleanBase = workerWsUrl.replace(/\/+$/, "");
    const wsEndpoint = `${cleanBase}/ws/stream?ticket=${encodeURIComponent(
      ticket,
    )}`;

    setStreamState((prev) =>
      prev === "CONNECTED" ? "CONNECTED" : "CONNECTING",
    );

    const ws = new WebSocket(wsEndpoint);
    wsRef.current = ws;

    ws.onopen = () => {
      if (manualCloseRef.current) {
        ws.close(1000, "Unmounted");
        return;
      }
      setStreamState("CONNECTED");
      setStatusNotice("");
      lastSentViewportRef.current = { width: 0, height: 0 };
      syncDeviceViewport(true);

      // Keep ngrok / proxy WebSocket alive when page is idle
      if (clientPingTimerRef.current) {
        clearInterval(clientPingTimerRef.current);
      }
      clientPingTimerRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping" }));
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === "pong") {
        return;
      }

      if (msg.type === "connected") {
        setStreamState("CONNECTED");
        setStatusNotice("");
        if (msg.viewport?.width && msg.viewport?.height) {
          setViewport({
            width: msg.viewport.width,
            height: msg.viewport.height,
          });
        }
        if (msg.currentUrl) setCurrentUrl(msg.currentUrl);
        if (msg.pageTitle) setPageTitle(msg.pageTitle);
        if (Array.isArray(msg.participants)) {
          setConnectedParticipants(msg.participants);
        }
        syncDeviceViewport(true);
        return;
      }

      if (
        msg.type === "viewport" &&
        msg.viewport?.width &&
        msg.viewport?.height
      ) {
        setViewport({
          width: msg.viewport.width,
          height: msg.viewport.height,
        });
        return;
      }

      if (msg.type === "frame") {
        renderFrame(msg.data);
        if (msg.currentUrl) setCurrentUrl(msg.currentUrl);
        if (msg.pageTitle) setPageTitle(msg.pageTitle);
        return;
      }

      if (msg.type === "navigation") {
        if (msg.currentUrl) setCurrentUrl(msg.currentUrl);
        if (msg.pageTitle) setPageTitle(msg.pageTitle);
        return;
      }

      if (msg.type === "participants" && Array.isArray(msg.participants)) {
        setConnectedParticipants(msg.participants);
        return;
      }

      if (msg.type === "notice" && msg.message) {
        setStatusNotice(msg.message);
        return;
      }

      if (msg.type === "revoked") {
        manualCloseRef.current = true;
        setStreamState("REVOKED");
        setStatusNotice(
          msg.message ||
            "Your access to this shared session was revoked by the owner.",
        );
        return;
      }

      if (msg.type === "session_state") {
        const nextStatus = msg.status || "DISCONNECTED";
        if (TERMINAL_STATES.includes(nextStatus)) {
          manualCloseRef.current = true;
          setStreamState(nextStatus);
          setStatusNotice(
            msg.statusReason || `Session is ${nextStatus.toLowerCase()}.`,
          );
        }
        onSessionStateChangeRef.current?.(msg);
        return;
      }

      if (msg.type === "error" && msg.message) {
        setStatusNotice(msg.message);
      }
    };

    ws.onclose = async (closeEvent) => {
      if (clientPingTimerRef.current) {
        clearInterval(clientPingTimerRef.current);
        clientPingTimerRef.current = null;
      }

      if (manualCloseRef.current) return;

      if (closeEvent.code === 4003) {
        manualCloseRef.current = true;
        setStreamState("REVOKED");
        setStatusNotice(
          closeEvent.reason ||
            "Your access to this shared session was revoked by the owner.",
        );
        return;
      }

      if (closeEvent.code === 4004) {
        manualCloseRef.current = true;
        setStreamState("EXPIRED");
        setStatusNotice(
          closeEvent.reason || "This browser session is no longer active.",
        );
        return;
      }

      if (closeEvent.code === 4001 && onRequestFreshTicketRef.current) {
        setStreamState("RECONNECTING");
        const fresh = await onRequestFreshTicketRef.current();
        if (fresh && !manualCloseRef.current) {
          setTicket(fresh);
          return;
        }
      }

      setStreamState("RECONNECTING");
      setStatusNotice(
        "Connection interrupted. Remote browser remains active — reconnecting...",
      );

      reconnectTimerRef.current = setTimeout(() => {
        if (!manualCloseRef.current) {
          setReconnectAttempt((n) => n + 1);
        }
      }, 3000);
    };

    return () => {
      manualCloseRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (clientPingTimerRef.current) {
        clearInterval(clientPingTimerRef.current);
        clientPingTimerRef.current = null;
      }
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, "Component unmounted");
      } else if (ws.readyState === WebSocket.CONNECTING) {
        ws.onopen = () => ws.close(1000, "Component unmounted");
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session?.sessionId,
    workerWsUrl,
    ticket,
    reconnectAttempt,
    renderFrame,
    syncDeviceViewport,
  ]);

  // Map CSS mouse/touch coordinates onto exact Chromium viewport coordinates
  const mapCanvasCoords = useCallback(
    (clientX, clientY) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };

      const scaleX = viewport.width / rect.width;
      const scaleY = viewport.height / rect.height;

      const x = Math.max(
        0,
        Math.min(
          viewport.width - 1,
          Math.round((clientX - rect.left) * scaleX),
        ),
      );
      const y = Math.max(
        0,
        Math.min(
          viewport.height - 1,
          Math.round((clientY - rect.top) * scaleY),
        ),
      );
      return { x, y };
    },
    [viewport.height, viewport.width],
  );

  // Lock outer page scroll and forward wheel/touch scrolling directly to remote browser whenever pointer is inside
  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container || !hasControl) return;

    const flushWheel = () => {
      const acc = wheelAccumRef.current;
      acc.rafId = null;
      if (acc.deltaX === 0 && acc.deltaY === 0) return;

      sendControlInput({
        action: "wheel",
        x: acc.x,
        y: acc.y,
        deltaX: Math.round(acc.deltaX),
        deltaY: Math.round(acc.deltaY),
      });

      acc.deltaX = 0;
      acc.deltaY = 0;
    };

    const handleNativeWheel = (e) => {
      if (STREAM_TERMINAL_STATES.includes(streamStateRef.current)) return;

      // Always trap wheel inside the remote browser window so the outer page never scrolls
      e.preventDefault();
      e.stopPropagation();

      const multiplier = e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? 600 : 1;
      const { x, y } = mapCanvasCoords(e.clientX, e.clientY);

      const acc = wheelAccumRef.current;
      acc.x = x;
      acc.y = y;
      acc.deltaX += e.deltaX * multiplier;
      acc.deltaY += e.deltaY * multiplier;

      if (!acc.rafId) {
        acc.rafId = window.requestAnimationFrame(flushWheel);
      }
    };

    let touchState = null;

    const handleTouchStart = (e) => {
      if (STREAM_TERMINAL_STATES.includes(streamStateRef.current)) return;
      if (e.touches.length === 1) {
        const t = e.touches[0];
        touchState = {
          startX: t.clientX,
          startY: t.clientY,
          lastX: t.clientX,
          lastY: t.clientY,
          moved: false,
        };
      }
    };

    const handleTouchMove = (e) => {
      if (STREAM_TERMINAL_STATES.includes(streamStateRef.current)) return;
      if (e.touches.length !== 1 || !touchState) return;
      const touch = e.touches[0];
      const totalDx = Math.abs(touch.clientX - touchState.startX);
      const totalDy = Math.abs(touch.clientY - touchState.startY);

      if (totalDx > 6 || totalDy > 6) {
        touchState.moved = true;
      }

      if (!touchState.moved) return;

      e.preventDefault();
      e.stopPropagation();

      const deltaX = (touchState.lastX - touch.clientX) * 1.4;
      const deltaY = (touchState.lastY - touch.clientY) * 1.4;
      touchState.lastX = touch.clientX;
      touchState.lastY = touch.clientY;

      const { x, y } = mapCanvasCoords(touch.clientX, touch.clientY);
      const acc = wheelAccumRef.current;
      acc.x = x;
      acc.y = y;
      acc.deltaX += deltaX;
      acc.deltaY += deltaY;

      if (!acc.rafId) {
        acc.rafId = window.requestAnimationFrame(flushWheel);
      }
    };

    const handleTouchEnd = () => {
      if (touchState && !touchState.moved) {
        const { x, y } = mapCanvasCoords(touchState.startX, touchState.startY);
        sendControlInput({ action: "mousedown", x, y, button: "left" });
        sendControlInput({ action: "mouseup", x, y, button: "left" });
      }
      touchState = null;
    };

    container.addEventListener("wheel", handleNativeWheel, { passive: false });
    container.addEventListener("touchstart", handleTouchStart, {
      passive: true,
    });
    container.addEventListener("touchmove", handleTouchMove, {
      passive: false,
    });
    container.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      container.removeEventListener("wheel", handleNativeWheel);
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      if (wheelAccumRef.current.rafId) {
        window.cancelAnimationFrame(wheelAccumRef.current.rafId);
        wheelAccumRef.current.rafId = null;
      }
    };
  }, [hasControl, mapCanvasCoords, sendControlInput]);

  const mapButtonName = (buttonCode) => {
    if (buttonCode === 2) return "right";
    if (buttonCode === 1) return "middle";
    return "left";
  };

  const handleMouseMove = (e) => {
    if (!hasControl) return;
    const now = performance.now();
    if (now - lastMoveSentRef.current < 120) return;
    lastMoveSentRef.current = now;
    const { x, y } = mapCanvasCoords(e.clientX, e.clientY);
    sendControlInput({ action: "mousemove", x, y });
  };

  const handleMouseDown = (e) => {
    if (!hasControl) return;
    canvasRef.current?.focus();
    const { x, y } = mapCanvasCoords(e.clientX, e.clientY);
    sendControlInput({
      action: "mousedown",
      x,
      y,
      button: mapButtonName(e.button),
    });
  };

  const handleMouseUp = (e) => {
    if (!hasControl) return;
    const { x, y } = mapCanvasCoords(e.clientX, e.clientY);
    sendControlInput({
      action: "mouseup",
      x,
      y,
      button: mapButtonName(e.button),
    });
  };

  const handleKeyDown = (e) => {
    if (!hasControl) return;
    if (PREVENTED_KEYS.has(e.key)) {
      e.preventDefault();
    }
    sendControlInput({ action: "keydown", key: e.key });
  };

  const handleKeyUp = (e) => {
    if (!hasControl) return;
    sendControlInput({ action: "keyup", key: e.key });
  };

  const handleManualReconnect = async () => {
    setStatusNotice("Refreshing stream connection...");
    if (onRequestFreshTicketRef.current) {
      const fresh = await onRequestFreshTicketRef.current();
      if (fresh) {
        setTicket(fresh);
      }
    }
    setReconnectAttempt((n) => n + 1);
  };

  const handlePasteSubmit = (e) => {
    e.preventDefault();
    if (!hasControl || !pasteText) return;
    sendControlInput({ action: "type", text: pasteText });
    setPasteText("");
  };

  const handleStopClick = async () => {
    if (!isOwner || !onStopSession || stopping) return;
    setStopping(true);
    try {
      await onStopSession(session.sessionId);
    } finally {
      setStopping(false);
    }
  };

  const badgeStyle = STATUS_STYLES[streamState] || STATUS_STYLES.DISCONNECTED;
  const isTerminal = STREAM_TERMINAL_STATES.includes(streamState);
  const deviceModeLabel =
    viewport.width < 640
      ? `Mobile (${viewport.width}×${viewport.height})`
      : viewport.width < 1024
        ? `Tablet (${viewport.width}×${viewport.height})`
        : `PC (${viewport.width}×${viewport.height})`;

  return (
    <div
      ref={workspaceRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 h-[100dvh] w-screen flex flex-col bg-[#0B1410] overflow-hidden"
          : "rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] shadow-sm overflow-hidden"
      }
    >
      {/* Top Role & Status Header */}
      <div
        className={`px-3 sm:px-5 py-2.5 sm:py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
          isFullscreen
            ? "bg-[#111E18] border-white/10 text-white"
            : "bg-[var(--bg-card-muted)] border-[var(--border-soft)]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {!isFullscreen && onBackToList && (
            <button
              type="button"
              onClick={onBackToList}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              ← All Sessions
            </button>
          )}

          <span
            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium border ${badgeStyle.badge}`}
          >
            <span className={`w-2 h-2 rounded-full ${badgeStyle.dot}`} />
            {badgeStyle.label}
          </span>

          <span
            className={`hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-mono border ${
              isFullscreen
                ? "bg-white/8 text-white/80 border-white/15"
                : "bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border-soft)]"
            }`}
          >
            {deviceModeLabel}
          </span>

          {isOwner ? (
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                isFullscreen
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/25"
                  : "bg-[var(--accent-tint)] text-[var(--accent-tint-text)] border-[var(--accent)]/20"
              }`}
            >
              Owner Control Active
            </span>
          ) : hasControl ? (
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                isFullscreen
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/25"
                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
              }`}
            >
              Shared Interactive Control
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25">
              View-Only Mode
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span
            className={`text-xs hidden lg:inline ${
              isFullscreen ? "text-white/70" : "text-[var(--text-muted)]"
            }`}
          >
            {connectedParticipants.length} participant
            {connectedParticipants.length === 1 ? "" : "s"} online
          </span>

          {/* Full Screen / Exit Full Screen Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              isFullscreen
                ? "bg-white/12 hover:bg-white/20 text-white border border-white/20"
                : "bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white shadow-xs"
            }`}
          >
            {isFullscreen ? (
              <>
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25"
                  />
                </svg>
                <span>Exit Full Screen</span>
              </>
            ) : (
              <>
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
                  />
                </svg>
                <span>Full Screen</span>
              </>
            )}
          </button>

          {!isTerminal && (
            <button
              type="button"
              onClick={handleManualReconnect}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                isFullscreen
                  ? "border-white/15 bg-white/8 text-white hover:bg-white/15"
                  : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--accent)]"
              }`}
            >
              Reconnect
            </button>
          )}

          {isOwner && !isTerminal && onStopSession && (
            <button
              type="button"
              onClick={handleStopClick}
              disabled={stopping}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
            >
              {stopping ? "Stopping..." : "Stop"}
            </button>
          )}
        </div>
      </div>

      {/* Browser Address & Navigation Toolbar */}
      <div
        className={`px-3 sm:px-4 py-2 border-b flex items-center gap-2 shrink-0 ${
          isFullscreen
            ? "bg-[#0E1914] border-white/10 text-white"
            : "bg-[var(--bg-page)] border-[var(--border-soft)]"
        }`}
      >
        {hasControl && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              title="Back"
              disabled={streamState !== "CONNECTED"}
              onClick={() =>
                sendControlInput({ action: "nav", command: "back" })
              }
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg border text-xs font-semibold disabled:opacity-40 transition cursor-pointer ${
                isFullscreen
                  ? "border-white/15 bg-white/8 text-white hover:bg-white/15"
                  : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--accent)]"
              }`}
            >
              ←
            </button>
            <button
              type="button"
              title="Forward"
              disabled={streamState !== "CONNECTED"}
              onClick={() =>
                sendControlInput({ action: "nav", command: "forward" })
              }
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg border text-xs font-semibold disabled:opacity-40 transition cursor-pointer ${
                isFullscreen
                  ? "border-white/15 bg-white/8 text-white hover:bg-white/15"
                  : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--accent)]"
              }`}
            >
              →
            </button>
            <button
              type="button"
              title="Reload Page"
              disabled={streamState !== "CONNECTED"}
              onClick={() =>
                sendControlInput({ action: "nav", command: "reload" })
              }
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg border text-xs font-semibold disabled:opacity-40 transition cursor-pointer ${
                isFullscreen
                  ? "border-white/15 bg-white/8 text-white hover:bg-white/15"
                  : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--accent)]"
              }`}
            >
              ↻
            </button>
          </div>
        )}

        <div
          className={`flex-1 min-w-0 px-2.5 sm:px-3 py-1.5 rounded-lg border flex items-center gap-2 text-xs ${
            isFullscreen
              ? "border-white/15 bg-black/40 text-white"
              : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)]"
          }`}
        >
          <span className="text-emerald-500 font-semibold shrink-0">HTTPS</span>
          <span className="truncate font-mono">{currentUrl}</span>
        </div>

        <div
          className={`text-[11px] truncate max-w-[240px] hidden md:block ${
            isFullscreen ? "text-white/60" : "text-[var(--text-muted)]"
          }`}
        >
          {pageTitle}
        </div>
      </div>

      {/* Optional Warning / Reconnect Notice Bar */}
      {statusNotice && !isTerminal && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/25 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={handleManualReconnect}
            className="underline font-semibold shrink-0 cursor-pointer"
          >
            Retry now
          </button>
        </div>
      )}

      {/* Main Live Viewport Canvas (overscroll-contain locks outer page scroll when pointer is inside) */}
      <div
        ref={canvasContainerRef}
        className={`group relative bg-[#0B1410] flex items-center justify-center overflow-hidden overscroll-contain select-none ${
          isFullscreen
            ? "flex-1 w-full min-h-0"
            : "w-full aspect-[3/4] sm:aspect-[4/3] lg:aspect-[16/10]"
        }`}
      >
        <canvas
          ref={canvasRef}
          width={viewport.width}
          height={viewport.height}
          tabIndex={hasControl ? 0 : -1}
          onContextMenu={(e) => e.preventDefault()}
          onMouseMove={hasControl ? handleMouseMove : undefined}
          onMouseDown={hasControl ? handleMouseDown : undefined}
          onMouseUp={hasControl ? handleMouseUp : undefined}
          onKeyDown={hasControl ? handleKeyDown : undefined}
          onKeyUp={hasControl ? handleKeyUp : undefined}
          className={`w-full h-full object-contain outline-none ${
            hasControl
              ? "cursor-default focus:ring-2 focus:ring-[var(--accent)]"
              : "pointer-events-none cursor-not-allowed"
          }`}
        />

        {/* Quick Full Screen Prompt Pill in Normal View */}
        {!isFullscreen && hasFirstFrame && !isTerminal && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 absolute bottom-3 right-3 px-3.5 py-2 rounded-xl bg-black/80 hover:bg-black text-white text-xs font-semibold border border-white/20 shadow-lg backdrop-blur-md transition-opacity cursor-pointer flex items-center gap-1.5"
          >
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
              />
            </svg>
            <span>Open Full Screen</span>
          </button>
        )}

        {/* Initial Connecting Overlay */}
        {!hasFirstFrame && !isTerminal && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B1410]/90 text-white p-6 text-center">
            <div className="w-9 h-9 rounded-full border-2 border-white/25 border-t-emerald-400 animate-spin mb-3" />
            <p className="text-sm font-medium">
              Attaching to isolated remote Chromium browser...
            </p>
            <p className="text-xs text-white/65 mt-1 max-w-md">
              This session stays active on the server even if you refresh or
              switch tabs.
            </p>
          </div>
        )}

        {/* Terminal State Overlay */}
        {isTerminal && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B1410]/92 text-white p-6 text-center">
            <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-white/10 border border-white/15 mb-3">
              {streamState}
            </span>
            <h3 className="font-display text-xl font-semibold">
              {streamState === "REVOKED"
                ? "Shared Access Revoked"
                : streamState === "EXPIRED"
                  ? "Browser Session Expired"
                  : streamState === "STOPPED"
                    ? "Browser Session Stopped"
                    : "Remote Browser Unavailable"}
            </h3>
            <p className="text-sm text-white/75 mt-2 max-w-md">
              {statusNotice ||
                "This remote browser session is no longer running."}
            </p>
            {onBackToList && (
              <button
                type="button"
                onClick={onBackToList}
                className="mt-5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition cursor-pointer"
              >
                Return to Browser Sessions
              </button>
            )}
          </div>
        )}
      </div>

      {/* Interactive Paste & Mobile Keyboard Helper Footer */}
      <div
        className={`px-3 sm:px-4 py-2 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
          isFullscreen
            ? "bg-[#111E18] border-white/10 text-white/75"
            : "bg-[var(--bg-card-muted)] border-[var(--border-soft)] text-[var(--text-muted)]"
        }`}
      >
        <p className="text-xs hidden sm:block">
          {hasControl
            ? isFullscreen
              ? "Full Screen active — click, type, scroll, and fill forms directly inside the remote browser."
              : "Hover or swipe inside the screen to scroll, click, and type directly — or open Full Screen."
            : "You are watching a live read-only view."}
        </p>

        {hasControl && !isTerminal && (
          <form
            onSubmit={handlePasteSubmit}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <input
              ref={pasteInputRef}
              type="text"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Type or paste text into active field..."
              maxLength={300}
              className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs border focus:outline-none sm:min-w-[210px] ${
                isFullscreen
                  ? "border-white/15 bg-black/40 text-white placeholder:text-white/40 focus:border-emerald-400"
                  : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-main)] focus:border-[var(--accent)]"
              }`}
            />
            <button
              type="submit"
              disabled={!pasteText || streamState !== "CONNECTED"}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 transition cursor-pointer shrink-0"
            >
              Send
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
