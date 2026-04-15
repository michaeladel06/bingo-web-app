/**
 * AdShield v3.0 — Elite Ad & Popup Suppression
 * Multi-layer defense: popup blocking, click-jacking prevention,
 * iframe isolation, tab-stealing protection, and DOM mutation monitoring.
 */
(function () {
  const log = (msg) =>
    console.log(`%c[AdShield] ${msg}`, "color: #ff1a17; font-weight: bold;");

  // ─────────────────────────────────────────────────
  // 1. BLOCK ALL POPUP / NEW-TAB APIS
  // ─────────────────────────────────────────────────
  const _nativeOpen = window.open.bind(window);

  const block = function (url, target) {
    log("Blocked popup/new-tab: " + (url || ""));
    try {
      const w = _nativeOpen(url, target);
      if (w) w.close();
    } catch (e) {}
    return null;
  };

  try {
    ["open", "alert", "confirm", "prompt", "showModalDialog"].forEach((api) => {
      Object.defineProperty(window, api, {
        value: api === "open" ? block : () => {},
        writable: false,
        configurable: false,
      });
    });
  } catch (e) {
    window.open = block;
    window.alert = window.confirm = window.prompt = () => {};
  }

  // ─────────────────────────────────────────────────
  // 2. INTERCEPT ALL LINK CLICKS — block external / _blank
  // ─────────────────────────────────────────────────
  document.addEventListener(
    "click",
    function (e) {
      const a = e.target.closest("a");
      if (!a) return;

      if (a.target === "_blank") {
        a.removeAttribute("target");
        log('Stripped target="_blank"');
      }

      const isExternal = a.host && a.host !== window.location.host;
      if (isExternal) {
        e.preventDefault();
        e.stopImmediatePropagation();
        log("Blocked external link: " + a.href);
        return false;
      }
    },
    true
  );

  // ─────────────────────────────────────────────────
  // 3. BLOCK CONSOLE CLEAR (anti-debug)
  // ─────────────────────────────────────────────────
  console.clear = () => log("Blocked console.clear().");

  // ─────────────────────────────────────────────────
  // 4. IFRAME CLICK-JACKING SHIELD
  //    Intercept all pointer events on iframes, allow them
  //    only after the first genuine user interaction.
  // ─────────────────────────────────────────────────
  let playerUnlocked = false;

  window.unlockPlayer = function () {
    playerUnlocked = true;
    const shield = document.getElementById("iframe-click-shield");
    if (shield) {
      shield.style.pointerEvents = "none";
      shield.style.opacity = "0";
    }
    log("Player interaction unlocked.");
  };

  window.lockPlayer = function () {
    playerUnlocked = false;
    const shield = document.getElementById("iframe-click-shield");
    if (shield) {
      shield.style.pointerEvents = "auto";
      shield.style.opacity = "0";
    }
    log("Player interaction locked.");
  };

  // ─────────────────────────────────────────────────
  // 5. DOM MUTATION MONITOR — kill injected ad overlays & scripts
  // ─────────────────────────────────────────────────
  const safeSelectors = [
    ".sidebar-overlay", ".player-modal", ".sidebar", ".hero", ".topbar",
    ".unified-top-bar", ".search-results-dropdown", ".details-btns",
    ".details-view", ".details-header", ".movie-card", ".movie-grid",
    ".ep-card", ".series-modal", ".series-controls", ".season-select-container",
    ".explore-series", ".series-page", ".video-wrap", ".movie-iframe",
    "#iframe-click-shield", "#player-modal", "#commentModal", ".tv-modal",
    ".player-intro-layer", ".player-interaction-layer",
  ];
  const isSafeNode = (node) =>
    safeSelectors.some((sel) => node.closest && node.closest(sel));

  const badScriptKeywords = [
    "ads", "pop", "track", "analytic", "click", "doubleclick",
    "disable-devtool", "devtools-detector", "pagead",
  ];

  const observer = new MutationObserver((mutations) => {
    mutations.forEach((m) => {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return; // Element nodes only

        // Strip target="_blank" from injected links
        if (node.tagName === "A" && node.target === "_blank") {
          node.removeAttribute("target");
        }

        // Remove bad ad scripts
        if (node.tagName === "SCRIPT" && node.src) {
          if (
            badScriptKeywords.some((k) => node.src.toLowerCase().includes(k)) &&
            !node.src.includes("webtorrent")
          ) {
            node.remove();
            log("Killed injected script: " + node.src);
            return;
          }
        }

        // Kill high-z-index overlays that are NOT part of our player
        if (isSafeNode(node)) return;
        const z = parseInt(window.getComputedStyle(node).zIndex || 0);
        if (z > 1000) {
          log("Killed injected high-z overlay (z=" + z + ")");
          node.remove();
        }
      });
    });
  });

  observer.observe(document.documentElement, { childList: true, subtree: true });

  // ─────────────────────────────────────────────────
  // 6. IFRAME appendChild HOOK — nullify window.open inside new iframes
  // ─────────────────────────────────────────────────
  const _origAppend = Node.prototype.appendChild;
  Node.prototype.appendChild = function (child) {
    if (child && child.tagName === "IFRAME") {
      child.addEventListener("load", () => {
        try {
          Object.defineProperty(child.contentWindow, "open", {
            value: block,
            writable: false,
            configurable: false,
          });
          // Intercept all window.location redirects within iframe
          Object.defineProperty(child.contentWindow.location, "href", {
            set(url) {
              if (url && !url.startsWith("about:")) {
                log("Blocked iframe location.href redirect → " + url);
                return;
              }
            },
          });
        } catch (e) {}
      });
    }
    return _origAppend.call(this, child);
  };

  // ─────────────────────────────────────────────────
  // 7. BLUR / VISIBILITY PROTECTION
  //    If the page loses focus while the player iframe is active,
  //    forcibly refocus to prevent popunders / tab steals.
  // ─────────────────────────────────────────────────
  window.addEventListener("blur", () => {
    const active = document.activeElement;
    if (active && active.tagName === "IFRAME") {
      log("Iframe gained focus and caused blur — pulling focus back.");
      setTimeout(() => {
        active.blur();
        window.focus();
      }, 0);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      log("Page hidden — likely ad opened new tab. Refocusing.");
      window.focus();
      try { document.documentElement.focus(); } catch (e) {}
    }
  });

  // ─────────────────────────────────────────────────
  // 8. HISTORY HIJACK PROTECTION
  // ─────────────────────────────────────────────────
  const isSafeUrl = (url) => {
    if (!url) return true;
    try {
      return new URL(url, window.location.origin).origin === window.location.origin;
    } catch (e) { return true; }
  };

  const _origPush = history.pushState;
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
  // 9. ACTIVE AD KILLER LOOP (5s interval)
  //    Scans DOM for rogue ad elements by keyword + z-index heuristics
  // ─────────────────────────────────────────────────
  const badKeywords = [
    "ad-", "sponsor", "promo", "banner", "adsense",
    "google_ads", "popup", "modal-ad", "popcash", "traffic",
  ];

  setInterval(() => {
    const els = document.querySelectorAll("div, iframe, ins, span, section, aside");
    const vw = window.innerWidth;

    els.forEach((el) => {
      if (isSafeNode(el)) return;

      const idClass = (el.id + " " + el.className).toLowerCase();
      if (badKeywords.some((k) => idClass.includes(k))) {
        el.remove();
        log("Killed ad element: " + idClass.substring(0, 40));
        return;
      }

      // Kill invisible large overlays
      const z = parseInt(el.style.zIndex || 0);
      if (z > 2000 && el.id !== "iframe-click-shield") {
        const cs = window.getComputedStyle(el);
        const invisible = parseFloat(cs.opacity) < 0.1 || cs.backgroundColor === "rgba(0, 0, 0, 0)";
        if (invisible && el.offsetWidth > vw * 0.5) {
          el.remove();
          log("Killed invisible click-catcher");
        }
      }
    });
  }, 5000);

  // ─────────────────────────────────────────────────
  // 10. PREVENT NAVIGATION WHILE PLAYER IS ACTIVE
  // ─────────────────────────────────────────────────
  window.addEventListener("beforeunload", (e) => {
    if (window.playerStarted) {
      log("Blocked navigation while player is active.");
      e.preventDefault();
      e.returnValue = "";
      return "";
    }
  });

  log("v3.0 Active & Protected.");
})();
