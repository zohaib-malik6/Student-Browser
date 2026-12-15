import { chromium } from "playwright";
import { config, isAllowedUrl } from "./config.js";
import { sendHeartbeatPayload } from "./heartbeatReporter.js";

const EXPIRY_PATTERNS = [
  /your session has expired/i,
  /session timed out/i,
  /session has timed out/i,
  /for your security.*timed out/i,
  /start your application again/i,
];

const ALLOWED_MOUSE_BUTTONS = new Set(["left", "right", "middle"]);

const MOBILE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const DESKTOP_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

const MAX_WS_BUFFERED_BYTES = 512 * 1024;

export class SessionManager {
  constructor() {
    this.browser = null;
    this.browserLaunching = null;
    this.sessions = new Map();
    this.reaperTimer = null;
    this.heartbeatTimer = null;
    this.shuttingDown = false;
  }

  async init() {
    await this.ensureBrowser();

    this.reaperTimer = setInterval(() => {
      this.enforceLifecycles().catch((err) =>
        console.error("[SessionManager] Lifecycle check error:", err),
      );
    }, 15_000);

    this.heartbeatTimer = setInterval(() => {
      this.flushHeartbeats().catch((err) =>
        console.error("[SessionManager] Heartbeat flush error:", err),
      );
    }, config.heartbeatIntervalMs);
  }

  async ensureBrowser() {
    if (this.browser && this.browser.isConnected()) {
      return this.browser;
    }

    if (this.browserLaunching) {
      return await this.browserLaunching;
    }

    this.browserLaunching = (async () => {
      console.log("[Chromium] Launching headless browser process...");

      const launchArgs = [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-blink-features=AutomationControlled",
        "--disable-infobars",
        "--window-size=1280,800",
        "--lang=en-GB,en",
        "--no-first-run",
        "--no-default-browser-check",
      ];

      const browser = await chromium
        .launch({
          headless: true,
          channel: "chrome",
          args: launchArgs,
        })
        .catch(() =>
          chromium.launch({
            headless: true,
            args: launchArgs,
          }),
        );

      browser.on("disconnected", () => {
        console.error("[Chromium] Browser process disconnected unexpectedly.");
        this.browser = null;
        this.markAllSessionsCrashed(
          "Browser engine disconnected unexpectedly. Please start a new session.",
        );
      });

      this.browser = browser;
      this.browserLaunching = null;
      console.log("[Chromium] Ready.");
      return browser;
    })();

    try {
      return await this.browserLaunching;
    } catch (err) {
      this.browserLaunching = null;
      throw err;
    }
  }

  async markAllSessionsCrashed(reason) {
    const updates = [];
    for (const entry of this.sessions.values()) {
      if (
        ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"].includes(
          entry.status,
        )
      ) {
        entry.status = "FAILED";
        entry.browserStatus = "CRASHED";
        entry.statusReason = reason;
        this.broadcastControl(entry, {
          type: "session_state",
          status: entry.status,
          browserStatus: entry.browserStatus,
          statusReason: reason,
        });
        for (const ws of entry.clients.keys()) {
          try {
            ws.close(1011, "Browser crashed");
          } catch {}
        }
        entry.clients.clear();
        updates.push(this.serializeSessionState(entry));
      }
    }
    this.sessions.clear();
    if (updates.length > 0) {
      await sendHeartbeatPayload(updates);
    }
  }

  getActiveCount() {
    let count = 0;
    for (const entry of this.sessions.values()) {
      if (
        ["PROVISIONING", "RUNNING", "IDLE", "DISCONNECTED"].includes(
          entry.status,
        )
      ) {
        count += 1;
      }
    }
    return count;
  }

  async startSession({ sessionId, targetUrl, expiresAt, isMobile, viewport }) {
    if (!sessionId) {
      const err = new Error("sessionId is required");
      err.status = 400;
      throw err;
    }

    const existing = this.sessions.get(sessionId);
    if (
      existing &&
      ["RUNNING", "IDLE", "DISCONNECTED"].includes(existing.status)
    ) {
      return this.serializeSessionState(existing);
    }

    const resolvedUrl = targetUrl || config.defaultTargetUrl;
    if (!isAllowedUrl(resolvedUrl)) {
      const err = new Error(
        "Target URL is outside the authorized government domain allowlist.",
      );
      err.status = 400;
      throw err;
    }

    if (this.getActiveCount() >= config.maxConcurrentSessions) {
      const err = new Error(
        `Worker concurrency limit (${config.maxConcurrentSessions}) reached.`,
      );
      err.status = 503;
      err.code = "CAPACITY_EXCEEDED";
      throw err;
    }

    const mobileMode = Boolean(isMobile);
    const initialW = mobileMode
      ? Math.max(360, Math.min(430, Number(viewport?.width) || 390))
      : Math.max(
          800,
          Math.min(1366, Number(viewport?.width) || config.viewportWidth),
        );
    const initialH = mobileMode
      ? Math.max(600, Math.min(920, Number(viewport?.height) || 844))
      : Math.max(
          540,
          Math.min(900, Number(viewport?.height) || config.viewportHeight),
        );

    const browser = await this.ensureBrowser();

    const contextOptions = {
      viewport: { width: initialW, height: initialH },
      deviceScaleFactor: 1,
      isMobile: mobileMode,
      hasTouch: mobileMode,
      reducedMotion: "reduce",
      locale: "en-GB",
      timezoneId: "Europe/London",
      userAgent: mobileMode ? MOBILE_USER_AGENT : DESKTOP_USER_AGENT,
    };

    if (config.proxyServer) {
      contextOptions.proxy = {
        server: config.proxyServer,
        ...(config.proxyUsername ? { username: config.proxyUsername } : {}),
        ...(config.proxyPassword ? { password: config.proxyPassword } : {}),
      };
      console.log(
        `[Session ${sessionId}] Routing traffic through proxy: ${config.proxyServer}`,
      );
    }

    const context = await browser.newContext(contextOptions);

    const page = await context.newPage();

    await page.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
      Object.defineProperty(navigator, "languages", {
        get: () => ["en-GB", "en"],
      });
      Object.defineProperty(navigator, "plugins", {
        get: () => [1, 2, 3, 4, 5],
      });
      if (!window.chrome) {
        window.chrome = { runtime: {} };
      }
    });

    const cdp = await context.newCDPSession(page);

    const parsedExpiry = expiresAt
      ? new Date(expiresAt)
      : new Date(Date.now() + 120 * 60_000);

    const entry = {
      sessionId,
      context,
      page,
      cdp,
      isMobile: mobileMode,
      viewportWidth: initialW,
      viewportHeight: initialH,
      status: "RUNNING",
      browserStatus: "LOADING",
      isLoading: true,
      targetUrl: resolvedUrl,
      currentUrl: resolvedUrl,
      pageTitle: "",
      statusReason: "",
      expiresAt: parsedExpiry,
      createdAt: new Date(),
      lastActivityAt: new Date(),
      screencastActive: false,
      lastFrameBase64: null,
      moveBusy: false,
      clients: new Map(),
    };

    this.sessions.set(sessionId, entry);

    context.on("page", async (popup) => {
      try {
        await popup
          .waitForLoadState("domcontentloaded", { timeout: 5000 })
          .catch(() => {});
        const popupUrl = popup.url();
        await popup.close().catch(() => {});
        if (popupUrl && isAllowedUrl(popupUrl)) {
          await page
            .goto(popupUrl, { waitUntil: "domcontentloaded", timeout: 20000 })
            .catch(() => {});
        }
      } catch {}
    });

    page.on("request", (req) => {
      if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
        const reqUrl = req.url();
        if (reqUrl && reqUrl !== "about:blank" && isAllowedUrl(reqUrl)) {
          entry.isLoading = true;
          entry.browserStatus = "LOADING";
          this.broadcastControl(entry, {
            type: "loading",
            loading: true,
            currentUrl: reqUrl,
          });
        }
      }
    });

    page.on("framenavigated", async (frame) => {
      if (frame !== page.mainFrame()) return;
      const newUrl = frame.url();
      if (!newUrl || newUrl === "about:blank") return;

      if (!isAllowedUrl(newUrl)) {
        console.warn(
          `[Session ${sessionId}] Blocked unauthorized navigation to ${newUrl}`,
        );
        entry.isLoading = false;
        this.broadcastControl(entry, {
          type: "loading",
          loading: false,
          currentUrl: entry.currentUrl,
          pageTitle: entry.pageTitle,
        });
        this.broadcastControl(entry, {
          type: "notice",
          level: "warning",
          message: "Navigation restricted to authorized GOV.UK domains.",
        });
        await page.goBack({ timeout: 5000 }).catch(async () => {
          await page
            .goto(entry.targetUrl, { waitUntil: "domcontentloaded" })
            .catch(() => {});
        });
        return;
      }

      entry.currentUrl = newUrl;
      entry.pageTitle = await page.title().catch(() => "");

      this.broadcastControl(entry, {
        type: "navigation",
        currentUrl: entry.currentUrl,
        pageTitle: entry.pageTitle,
      });

      await this.inspectForThirdPartyExpiry(entry);
    });

    page.on("domcontentloaded", async () => {
      entry.currentUrl = page.url();
      entry.pageTitle = await page.title().catch(() => "");
      this.broadcastControl(entry, {
        type: "navigation",
        currentUrl: entry.currentUrl,
        pageTitle: entry.pageTitle,
      });
    });

    page.on("load", async () => {
      entry.currentUrl = page.url();
      entry.pageTitle = await page.title().catch(() => "");
      entry.browserStatus = "PAGE_LOADED";
      entry.isLoading = false;
      this.broadcastControl(entry, {
        type: "loading",
        loading: false,
        currentUrl: entry.currentUrl,
        pageTitle: entry.pageTitle,
      });
      await this.inspectForThirdPartyExpiry(entry);
    });

    page.on("requestfailed", (req) => {
      if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
        entry.isLoading = false;
        this.broadcastControl(entry, {
          type: "loading",
          loading: false,
          currentUrl: entry.currentUrl,
          pageTitle: entry.pageTitle,
        });
      }
    });

    page.on("crash", async () => {
      console.error(`[Session ${sessionId}] Page crashed.`);
      await this.terminateSession(sessionId, {
        status: "FAILED",
        browserStatus: "CRASHED",
        statusReason: "Remote browser tab crashed unexpectedly.",
      });
    });

    cdp.on("Page.screencastFrame", (event) => {
      entry.lastFrameBase64 = event.data;

      cdp
        .send("Page.screencastFrameAck", {
          sessionId: event.sessionId,
        })
        .catch(() => {});

      if (entry.clients.size > 0) {
        let frameMsg = null;

        for (const ws of entry.clients.keys()) {
          if (
            ws.readyState === 1 &&
            ws.bufferedAmount < MAX_WS_BUFFERED_BYTES
          ) {
            if (!frameMsg) {
              frameMsg = JSON.stringify({
                type: "frame",
                data: event.data,
                metadata: event.metadata || null,
                currentUrl: entry.currentUrl,
                pageTitle: entry.pageTitle,
              });
            }
            ws.send(frameMsg);
          }
        }
      }
    });

    try {
      await page.goto(resolvedUrl, {
        waitUntil: "domcontentloaded",
        timeout: 25000,
      });
      entry.currentUrl = page.url();
      entry.pageTitle = await page.title().catch(() => "");
      entry.browserStatus = "PAGE_LOADED";
      entry.isLoading = false;
    } catch (navErr) {
      entry.isLoading = false;
      console.warn(
        `[Session ${sessionId}] Initial navigation notice: ${navErr.message}`,
      );
      entry.statusReason = `Navigation warning: ${navErr.message}`;
    }

    console.log(
      `[Session ${sessionId}] Provisioned (${this.getActiveCount()}/${config.maxConcurrentSessions} active)`,
    );

    return this.serializeSessionState(entry);
  }

  async inspectForThirdPartyExpiry(entry) {
    if (!entry || entry.status === "EXPIRED" || entry.status === "STOPPED")
      return;
    try {
      const title = entry.pageTitle || "";
      const url = entry.currentUrl || "";
      const bodySnippet = await entry.page
        .evaluate(() => (document.body?.innerText || "").slice(0, 1500))
        .catch(() => "");

      const combined = `${title}\n${url}\n${bodySnippet}`;
      if (EXPIRY_PATTERNS.some((rx) => rx.test(combined))) {
        entry.status = "EXPIRED";
        entry.browserStatus = "SESSION_EXPIRED";
        entry.statusReason =
          "The third-party government portal session timed out or expired.";

        this.broadcastControl(entry, {
          type: "session_state",
          status: entry.status,
          browserStatus: entry.browserStatus,
          statusReason: entry.statusReason,
        });

        await sendHeartbeatPayload([this.serializeSessionState(entry)]);
      }
    } catch {}
  }

  getSession(sessionId) {
    return this.sessions.get(sessionId) || null;
  }

  async attachClient(sessionId, ws, clientInfo) {
    const entry = this.sessions.get(sessionId);
    if (!entry) {
      return { ok: false, reason: "Session not found on worker." };
    }

    if (["STOPPED", "EXPIRED", "FAILED"].includes(entry.status)) {
      return {
        ok: false,
        reason:
          entry.statusReason || `Session is ${entry.status.toLowerCase()}.`,
      };
    }

    for (const [existingWs, meta] of entry.clients.entries()) {
      if (
        meta.participantId === clientInfo.participantId &&
        existingWs !== ws
      ) {
        try {
          existingWs.close(4002, "Replaced by a newer connection");
        } catch {}
        entry.clients.delete(existingWs);
      }
    }

    entry.clients.set(ws, clientInfo);
    entry.lastActivityAt = new Date();
    if (entry.status === "DISCONNECTED" || entry.status === "IDLE") {
      entry.status = "RUNNING";
    }

    await this.ensureScreencastRunning(entry);

    ws.send(
      JSON.stringify({
        type: "connected",
        sessionId: entry.sessionId,
        role: clientInfo.role,
        participantId: clientInfo.participantId,
        status: entry.status,
        browserStatus: entry.browserStatus,
        isLoading: Boolean(entry.isLoading),
        currentUrl: entry.currentUrl,
        pageTitle: entry.pageTitle,
        isMobile: entry.isMobile,
        viewport: {
          width: entry.viewportWidth,
          height: entry.viewportHeight,
        },
        participants: this.listConnectedParticipants(entry),
      }),
    );

    if (entry.lastFrameBase64) {
      ws.send(
        JSON.stringify({
          type: "frame",
          data: entry.lastFrameBase64,
          currentUrl: entry.currentUrl,
          pageTitle: entry.pageTitle,
        }),
      );
    } else {
      try {
        const snap = await entry.cdp.send("Page.captureScreenshot", {
          format: "jpeg",
          quality: Math.min(65, Number(config.screencastQuality) || 60),
        });
        if (snap?.data) {
          entry.lastFrameBase64 = snap.data;
          ws.send(
            JSON.stringify({
              type: "frame",
              data: snap.data,
              currentUrl: entry.currentUrl,
              pageTitle: entry.pageTitle,
            }),
          );
        }
      } catch {}
    }

    this.broadcastParticipants(entry);
    sendHeartbeatPayload([this.serializeSessionState(entry)]).catch(() => {});

    return { ok: true };
  }

  async detachClient(sessionId, ws) {
    const entry = this.sessions.get(sessionId);
    if (!entry) return;

    entry.clients.delete(ws);

    if (entry.clients.size === 0) {
      await this.pauseScreencast(entry);
      if (entry.status === "RUNNING") {
        entry.status = "DISCONNECTED";
      }
    } else {
      this.broadcastParticipants(entry);
    }

    sendHeartbeatPayload([this.serializeSessionState(entry)]).catch(() => {});
  }

  async kickParticipant(sessionId, participantId) {
    const entry = this.sessions.get(sessionId);
    if (!entry) return 0;

    let kicked = 0;
    for (const [ws, meta] of entry.clients.entries()) {
      if (meta.participantId === participantId) {
        try {
          ws.send(
            JSON.stringify({
              type: "revoked",
              message:
                "Your access to this shared session was revoked by the owner.",
            }),
          );
          ws.close(4003, "Access revoked");
        } catch {}
        entry.clients.delete(ws);
        kicked += 1;
      }
    }

    if (kicked > 0) {
      if (entry.clients.size === 0) {
        await this.pauseScreencast(entry);
      } else {
        this.broadcastParticipants(entry);
      }
      sendHeartbeatPayload([this.serializeSessionState(entry)]).catch(() => {});
    }

    return kicked;
  }

  async ensureScreencastRunning(entry) {
    if (entry.screencastActive) return;
    try {
      const baseQuality = Number(config.screencastQuality) || 62;
      const quality =
        entry.clients.size > 1
          ? Math.max(48, Math.min(58, baseQuality))
          : Math.max(55, Math.min(68, baseQuality));

      await entry.cdp.send("Page.startScreencast", {
        format: "jpeg",
        quality,
        maxWidth: entry.viewportWidth,
        maxHeight: entry.viewportHeight,
        everyNthFrame: 1,
      });
      entry.screencastActive = true;
    } catch (err) {
      console.warn(
        `[Session ${entry.sessionId}] startScreencast error: ${err.message}`,
      );
    }
  }

  async pauseScreencast(entry) {
    if (!entry.screencastActive) return;
    try {
      await entry.cdp.send("Page.stopScreencast");
    } catch {}
    entry.screencastActive = false;
  }

  async handleOwnerInput(sessionId, ws, payload) {
    const entry = this.sessions.get(sessionId);
    if (!entry) return;

    const client = entry.clients.get(ws);
    if (!client || (client.role !== "OWNER" && client.role !== "EDITOR")) {
      ws.send(
        JSON.stringify({
          type: "error",
          code: "READ_ONLY",
          message: "View-only participants cannot interact with the browser.",
        }),
      );
      return;
    }

    if (!["RUNNING", "IDLE", "DISCONNECTED"].includes(entry.status)) {
      return;
    }

    if (payload.action === "mousemove" && entry.moveBusy) {
      return;
    }

    entry.lastActivityAt = new Date();
    if (entry.status !== "RUNNING") {
      entry.status = "RUNNING";
    }

    const clampX = (val) =>
      Math.max(
        0,
        Math.min(entry.viewportWidth - 1, Math.round(Number(val) || 0)),
      );
    const clampY = (val) =>
      Math.max(
        0,
        Math.min(entry.viewportHeight - 1, Math.round(Number(val) || 0)),
      );

    try {
      switch (payload.action) {
        case "viewport": {
          const nextW = Math.max(
            360,
            Math.min(1366, Math.round(Number(payload.width) || 1280)),
          );
          const nextH = Math.max(
            540,
            Math.min(920, Math.round(Number(payload.height) || 800)),
          );
          if (nextW === entry.viewportWidth && nextH === entry.viewportHeight) {
            break;
          }
          entry.viewportWidth = nextW;
          entry.viewportHeight = nextH;
          await entry.page.setViewportSize({ width: nextW, height: nextH });
          if (entry.screencastActive) {
            await this.pauseScreencast(entry);
            await this.ensureScreencastRunning(entry);
          }
          this.broadcastControl(entry, {
            type: "viewport",
            viewport: { width: nextW, height: nextH },
          });
          break;
        }
        case "mousemove": {
          entry.moveBusy = true;
          try {
            await entry.page.mouse.move(clampX(payload.x), clampY(payload.y));
          } finally {
            entry.moveBusy = false;
          }
          break;
        }
        case "click": {
          const btn = ALLOWED_MOUSE_BUTTONS.has(payload.button)
            ? payload.button
            : "left";
          await entry.page.mouse.click(clampX(payload.x), clampY(payload.y), {
            button: btn,
          });
          break;
        }
        case "mousedown": {
          const btn = ALLOWED_MOUSE_BUTTONS.has(payload.button)
            ? payload.button
            : "left";
          await entry.page.mouse.move(clampX(payload.x), clampY(payload.y));
          await entry.page.mouse.down({ button: btn });
          break;
        }
        case "mouseup": {
          const btn = ALLOWED_MOUSE_BUTTONS.has(payload.button)
            ? payload.button
            : "left";
          await entry.page.mouse.up({ button: btn });
          break;
        }
        case "wheel": {
          const dx = Math.max(
            -1200,
            Math.min(1200, Number(payload.deltaX) || 0),
          );
          const dy = Math.max(
            -1200,
            Math.min(1200, Number(payload.deltaY) || 0),
          );
          await entry.page.mouse.wheel(dx, dy);
          break;
        }
        case "keydown": {
          if (typeof payload.key === "string" && payload.key.length <= 32) {
            await entry.page.keyboard.down(payload.key);
          }
          break;
        }
        case "keyup": {
          if (typeof payload.key === "string" && payload.key.length <= 32) {
            await entry.page.keyboard.up(payload.key);
          }
          break;
        }
        case "type": {
          if (typeof payload.text === "string" && payload.text.length <= 500) {
            await entry.page.keyboard.insertText(payload.text);
          }
          break;
        }
        case "nav": {
          if (payload.command === "back") {
            entry.isLoading = true;
            this.broadcastControl(entry, {
              type: "loading",
              loading: true,
              currentUrl: entry.currentUrl,
            });
            await entry.page.goBack({ timeout: 10000 }).catch(() => {});
            entry.isLoading = false;
            this.broadcastControl(entry, {
              type: "loading",
              loading: false,
              currentUrl: entry.currentUrl,
              pageTitle: entry.pageTitle,
            });
          } else if (payload.command === "forward") {
            entry.isLoading = true;
            this.broadcastControl(entry, {
              type: "loading",
              loading: true,
              currentUrl: entry.currentUrl,
            });
            await entry.page.goForward({ timeout: 10000 }).catch(() => {});
            entry.isLoading = false;
            this.broadcastControl(entry, {
              type: "loading",
              loading: false,
              currentUrl: entry.currentUrl,
              pageTitle: entry.pageTitle,
            });
          } else if (payload.command === "reload") {
            entry.isLoading = true;
            this.broadcastControl(entry, {
              type: "loading",
              loading: true,
              currentUrl: entry.currentUrl,
            });
            await entry.page.reload({ timeout: 15000 }).catch(() => {});
            entry.isLoading = false;
            this.broadcastControl(entry, {
              type: "loading",
              loading: false,
              currentUrl: entry.currentUrl,
              pageTitle: entry.pageTitle,
            });
          } else if (payload.command === "stop") {
            await entry.cdp.send("Page.stopLoading").catch(() => {});
            entry.isLoading = false;
            this.broadcastControl(entry, {
              type: "loading",
              loading: false,
              currentUrl: entry.currentUrl,
              pageTitle: entry.pageTitle,
            });
          }
          break;
        }
        default:
          break;
      }
    } catch (err) {
      if (!String(err.message).includes("Target closed")) {
        console.debug(`[Session ${sessionId}] Input notice: ${err.message}`);
      }
    }
  }

  listConnectedParticipants(entry) {
    const list = [];
    for (const meta of entry.clients.values()) {
      list.push({
        participantId: meta.participantId,
        role: meta.role,
        displayName: meta.displayName,
      });
    }
    return list;
  }

  broadcastParticipants(entry) {
    this.broadcastControl(entry, {
      type: "participants",
      participants: this.listConnectedParticipants(entry),
    });
  }

  broadcastControl(entry, obj) {
    if (!entry || entry.clients.size === 0) return;
    const text = JSON.stringify(obj);
    for (const ws of entry.clients.keys()) {
      if (ws.readyState === 1) {
        ws.send(text);
      }
    }
  }

  serializeSessionState(entry) {
    let ownerConnected = false;
    let activeViewerCount = 0;
    const connectedParticipantIds = [];

    for (const meta of entry.clients.values()) {
      connectedParticipantIds.push(meta.participantId);
      if (meta.role === "OWNER") {
        ownerConnected = true;
      } else {
        activeViewerCount += 1;
      }
    }

    return {
      sessionId: entry.sessionId,
      workerId: config.workerId,
      status: entry.status,
      browserStatus: entry.browserStatus,
      connectionStatus: entry.clients.size > 0 ? "ONLINE" : "OFFLINE",
      currentUrl: entry.currentUrl,
      pageTitle: entry.pageTitle,
      statusReason: entry.statusReason,
      ownerConnected,
      activeViewerCount,
      connectedParticipantIds,
      lastActivityAt: entry.lastActivityAt.toISOString(),
    };
  }

  async terminateSession(
    sessionId,
    {
      status = "STOPPED",
      browserStatus = "CLOSED",
      statusReason = "Session stopped.",
    } = {},
  ) {
    const entry = this.sessions.get(sessionId);
    if (!entry) return null;

    entry.status = status;
    entry.browserStatus = browserStatus;
    entry.statusReason = statusReason;

    this.broadcastControl(entry, {
      type: "session_state",
      status,
      browserStatus,
      statusReason,
    });

    for (const ws of entry.clients.keys()) {
      try {
        ws.close(1000, statusReason);
      } catch {}
    }
    entry.clients.clear();

    await this.pauseScreencast(entry);
    try {
      await entry.cdp.detach();
    } catch {}
    try {
      await entry.context.close();
    } catch {}

    this.sessions.delete(sessionId);
    const snapshot = this.serializeSessionState(entry);
    await sendHeartbeatPayload([snapshot]);
    console.log(`[Session ${sessionId}] Terminated (${status})`);
    return snapshot;
  }

  async enforceLifecycles() {
    const now = Date.now();
    for (const [sessionId, entry] of Array.from(this.sessions.entries())) {
      if (entry.expiresAt && entry.expiresAt.getTime() <= now) {
        await this.terminateSession(sessionId, {
          status: "EXPIRED",
          browserStatus: "SESSION_EXPIRED",
          statusReason: "Session reached its maximum configured lifetime.",
        });
        continue;
      }

      const idleForMs = now - entry.lastActivityAt.getTime();
      if (idleForMs >= config.idleTimeoutMs) {
        await this.terminateSession(sessionId, {
          status: "EXPIRED",
          browserStatus: "SESSION_EXPIRED",
          statusReason:
            "Session closed automatically after extended inactivity.",
        });
        continue;
      }

      if (
        entry.clients.size === 0 &&
        entry.status === "RUNNING" &&
        idleForMs >= 5 * 60_000
      ) {
        entry.status = "IDLE";
      }
    }
  }

  async flushHeartbeats() {
    if (this.sessions.size === 0) return;
    const payload = [];
    for (const entry of this.sessions.values()) {
      payload.push(this.serializeSessionState(entry));
    }
    await sendHeartbeatPayload(payload);
  }

  async shutdown() {
    if (this.shuttingDown) return;
    this.shuttingDown = true;

    clearInterval(this.reaperTimer);
    clearInterval(this.heartbeatTimer);

    const ids = Array.from(this.sessions.keys());
    for (const id of ids) {
      await this.terminateSession(id, {
        status: "FAILED",
        browserStatus: "CLOSED",
        statusReason: "Browser worker restarted or shut down.",
      });
    }

    if (this.browser) {
      try {
        await this.browser.close();
      } catch {}
      this.browser = null;
    }
  }
}
