/**
 * AdShield v3.1 — Safe Ad & Popup Suppression
 * Protects against popups, redirects, and ad overlays
 * WITHOUT interfering with page content rendering.
 */
(function () {
  "use strict";

  const log = (msg) =>
    console.log(`%c[AdShield] ${msg}`, "color: #ff1a17; font-weight: bold;");

  // ─────────────────────────────────────────────────
  // 1. BLOCK ALL POPUP / NEW-TAB APIS
  // ─────────────────────────────────────────────────
  const _nativeOpen = window.open.bind(window);

  const block = function (url, target) {
    log("Blocked popup: " + (url || ""));
    try {
      const w = _nativeOpen(url, target);
      if (w) w.close();
    } catch (e) {}
    return null;
  };

  try {
    Object.defineProperty(window, "open", {
      value: block,
      writable: false,
      configurable: false,
    });
  } catch (e) {
    window.open = block;
  }

  // Silence alert/confirm/prompt (ad networks abuse these)
  window.alert   = () => {};
  window.confirm = () => false;
  window.prompt  = () => null;

  // ─────────────────────────────────────────────────
  // 2. BLOCK EXTERNAL LINK NAVIGATION
  // ─────────────────────────────────────────────────
  document.addEventListener("click", function (e) {
    const a = e.target.closest("a");
    if (!a) return;

    // Strip _blank
    if (a.target === "_blank") {
      a.removeAttribute("target");
    }

    // Block external navigation (only for actual <a> elements with href)
    const isExternal = a.host && a.host !== window.location.host;
    if (isExternal && a.href && !a.href.startsWith("javascript:")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      log("Blocked external link: " + a.href);
      return false;
    }
  }, true);

  // ─────────────────────────────────────────────────
  // 3. PREVENT CONSOLE CLEAR (anti-debug scripts)
  // ─────────────────────────────────────────────────
  console.clear = () => log("Blocked console.clear().");

  // ─────────────────────────────────────────────────
  // 4. DOM MUTATION MONITOR
  //    Only kills injected <script> tags with bad domains
  //    and injected <a target=_blank> links.
  //    Does NOT touch elements by z-index (too aggressive).
  // ─────────────────────────────────────────────────
  const badScriptKeywords = [
    "popcash", "popads", "exoclick", "trafficjunky",
    "adsterra", "hilltopads", "doubleclick", "disable-devtool",
    "devtools-detector",
  ];

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((m) => {
      m.addedNodes.forEach((node) => {
        if (!node || node.nodeType !== 1) return;

        // Strip _blank from injected links
        if (node.tagName === "A" && node.target === "_blank") {
          node.removeAttribute("target");
        }

        // Kill known bad ad scripts
        if (node.tagName === "SCRIPT" && node.src) {
          const src = node.src.toLowerCase();
          if (badScriptKeywords.some((k) => src.includes(k))) {
            node.remove();
            log("Killed bad script: " + node.src);
          }
        }
      });
    });
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  // ─────────────────────────────────────────────────
  // 5. BLUR / POPUNDER PROTECTION
  //    If an iframe is the active element and the page loses
  //    focus, immediately refocus the window.
  // ─────────────────────────────────────────────────
  window.addEventListener("blur", () => {
    if (
      document.activeElement &&
      document.activeElement.tagName === "IFRAME" &&
      !window.playerStarted
    ) {
      log("Iframe blur detected (pre-playback) — refocusing.");
      setTimeout(() => {
        document.activeElement.blur();
        window.focus();
      }, 0);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !window.playerStarted) {
      log("Page hidden before playback — possible popunder.");
      window.focus();
    }
  });

  // ─────────────────────────────────────────────────
  // 6. HISTORY HIJACK PROTECTION
  // ─────────────────────────────────────────────────
  const isSafeUrl = (url) => {
    if (!url) return true;
    try {
      return new URL(url, window.location.origin).origin === window.location.origin;
    } catch (e) {
      return true;
    }
  };

  const _origPush    = history.pushState;
  const _origReplace = history.replaceState;

  history.pushState = function (s, t, url) {
    if (isSafeUrl(url)) return _origPush.apply(this, arguments);
    log("Blocked history.pushState → " + url);
  };

  history.replaceState = function (s, t, url) {
    if (isSafeUrl(url)) return _origReplace.apply(this, arguments);
    log("Blocked history.replaceState → " + url);
  };

  // ─────────────────────────────────────────────────
  // 7. ACTIVE AD KILLER LOOP (every 5s)
  //    Only targets elements with explicitly bad class/id names.
  //    Never removes elements by z-index alone.
  // ─────────────────────────────────────────────────
  const adKeywords = [
    "popcash", "popads", "adsterra", "exoclick",
    "google_ads", "adsense", "modal-ad", "pop-overlay",
  ];

  const safeIds = new Set([
    "player-modal", "iframe-click-shield", "commentModal",
    "tv-modal", "player-intro-layer", "player-interaction-layer",
    "crew-ftip", "video-wrap", "searchSuggestions",
  ]);

  setInterval(() => {
    document.querySelectorAll("div[id], div[class], iframe:not(#movie-iframe), ins").forEach((el) => {
      if (safeIds.has(el.id)) return;
      if (el.closest("#player-modal, .sidebar, .unified-top-bar, .page-content, .main")) return;

      const idClass = ((el.id || "") + " " + (el.className || "")).toLowerCase();
      if (adKeywords.some((k) => idClass.includes(k))) {
        el.remove();
        log("Killed ad element: " + idClass.substring(0, 60));
      }
    });
  }, 5000);

  // ─────────────────────────────────────────────────
  // 8. PREVENT NAVIGATION WHILE PLAYER IS ACTIVE
  // ─────────────────────────────────────────────────
  window.addEventListener("beforeunload", (e) => {
    if (window.playerStarted) {
      log("Blocked navigation during playback.");
      e.preventDefault();
      e.returnValue = "";
      return "";
    }
  });

  log("v3.1 Active — Safe Mode.");
})();
