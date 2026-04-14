/**
 * AdShield v2.5 - Professional Content Protection & Interaction Security
 * Designed for High-Premium Movie Streaming Experiences.
 */
(function () {
  const log = (msg) =>
    console.log(`%c[AdShield] ${msg}`, "color: #ff1a17; font-weight: bold;");

  // --- 1. Global API Protection ---
  // Capture native open before overriding — so we can open & instantly close anything that slips through
  const _nativeOpen = window.open.bind(window);

  const block = function (url, target) {
    log("Blocked popup/new-tab attempt: " + (url || ''));
    // Try to open and immediately close to prevent flash
    try {
      const w = _nativeOpen(url, target);
      if (w) { w.close(); }
    } catch(e) {}
    return null;
  };

  try {
    const APIs = ["open", "alert", "confirm", "prompt", "showModalDialog"];
    APIs.forEach((api) => {
      Object.defineProperty(window, api, {
        value: block,
        writable: false,
        configurable: false,
      });
    });
  } catch (e) {
    window.open = window.alert = window.confirm = window.prompt = block;
  }

  // --- 2. Link & Navigation Security ---
  document.addEventListener(
    "click",
    function (e) {
      const a = e.target.closest("a");
      if (a) {
        // Block all target="_blank"
        if (a.target === "_blank") {
          a.target = "_self";
          log('Stripped target="_blank"');
        }
        // Block external redirects
        const isExternal = a.host && !window.location.host.includes(a.host);
        if (isExternal && !a.href.startsWith("javascript:")) {
          e.preventDefault();
          e.stopPropagation();
          log(`Blocked external link: ${a.href}`);
          return false;
        }
      }
    },
    true,
  );

  // Prevents scripts like 'disable-devtool' from clearing our logs
  const _origClear = console.clear.bind(console);
  console.clear = () => log("Prevented script from clearing console.");

  // --- 3. DOM Integrity Monitor ---
  const observer = new MutationObserver((mutations) => {
    mutations.forEach((m) => {
      m.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;

        // Cleanup <a> tags
        if (node.tagName === "A" && node.target === "_blank") {
          node.removeAttribute("target");
        }

        // Remove suspicious high-z elements (common in ad overlays)
        const style = window.getComputedStyle(node);
        const zIndex = parseInt(style.zIndex);
        if (
          zIndex > 1000 &&
          !node.closest(".sidebar") &&
          !node.closest(".player-modal") &&
          !node.closest(".topbar") &&
          node.id !== "crew-ftip"
        ) {
          log("Removed high-z-index injected overlay");
          node.remove();
        }

        // Auto-remove known ad domains in scripts
        if (node.tagName === "SCRIPT" && node.src) {
          const skechy = [
            "ads",
            "pop",
            "track",
            "analytic",
            "click",
            "doubleclick",
            "disable-devtool",
            "devtools-detector"
          ];
          if (
            skechy.some((s) => node.src.includes(s)) &&
            !node.src.includes("webtorrent")
          ) {
            log(`Blocked anti-user script: ${node.src}`);
            node.remove();
          }
        }
      });
    });
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  // --- 4. Special Iframe Interception ---
  const origAppend = Node.prototype.appendChild;
  Node.prototype.appendChild = function (child) {
    if (child.tagName === "IFRAME") {
      log("Infecting new iframe with protection");
      try {
        // Ensure the iframe's internal window.open is also blocked
        Object.defineProperty(child.contentWindow, "open", {
          value: block,
          writable: false,
          configurable: false,
        });
      } catch (e) {}
    }
    return origAppend.call(this, child);
  };

  // --- 5. Popunder & Blur Protection ---
  let lastBlur = 0;
  window.addEventListener("blur", () => {
    lastBlur = Date.now();
    // If we lose focus while an iframe is active, an ad likely popped up
    if (document.activeElement && document.activeElement.tagName === "IFRAME") {
      // Don't kill focus if it's the movie player - some players need a one-time popup to start
      if (document.activeElement.id === "movie-iframe") return;
      
      log("Popup detected via iframe blur - instant refocus");
      document.activeElement.blur(); 
      window.focus();                
    }
  });

  // --- 5b. Visibility Change Shield (Desktop only) ---
  // On mobile, the tab naturally goes hidden when the native video player opens — don't fight it
  const isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  if (!isTouchDevice) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        log("Tab hidden — killing popup instantly");
        window.focus();
        try { document.documentElement.focus(); } catch(e) {}
      }
    });
  }

  // --- 6. History & Redirect Protection ---
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  // Only allow history changes to our own domain or relative paths
  const isSafeUrl = (url) => {
    if (!url) return true;
    try {
      const u = new URL(url, window.location.origin);
      return u.origin === window.location.origin;
    } catch (e) {
      return true; // Path likely relative
    }
  };

  history.pushState = function (state, title, url) {
    if (isSafeUrl(url)) return originalPushState.apply(this, arguments);
    log(`Blocked history.pushState to external: ${url}`);
  };
  history.replaceState = function (state, title, url) {
    if (isSafeUrl(url)) return originalReplaceState.apply(this, arguments);
    log(`Blocked history.replaceState to external: ${url}`);
  };

  // --- 7. Optimized Active Ad Killer Loop ---
  const badKeywords = ["ad-", "sponsor", "promo", "overlay", "banner", "adsense", "google_ads", "popup", "modal-ad"];
  const safeContainers = ".player-modal, .sidebar, .hero, .topbar, .unified-top-bar, .search-results-dropdown, .details-btns, .details-view, .details-header, .movie-card, .movie-grid, .ep-card, .series-modal, .series-controls, .season-select-container, .explore-series, .series-page, .video-wrap, .movie-iframe";

  setInterval(() => {
    // Only query specific potentially suspicious elements to scan
    const elementsToScan = document.querySelectorAll("div, iframe, ins, span, section");
    const viewportWidth = window.innerWidth;

    elementsToScan.forEach((el) => {
      // 1. Skip if element is clearly part of our safe UI structure
      if (el.closest(safeContainers)) return;

      const idClass = (el.id + " " + el.className).toLowerCase();
      const isSuspect = badKeywords.some((k) => idClass.includes(k));

      if (isSuspect) {
        el.remove();
        log("Killed ad element");
        return; 
      }

      // 2. Check for invisible fullscreen overlays (expensive check, only run if z-index is high)
      const elZ = parseInt(el.style.zIndex);
      if (elZ > 2000 && el.id !== "iframe-shield") {
        const style = window.getComputedStyle(el);
        const isInvisible = parseFloat(style.opacity) < 0.1 || style.backgroundColor.includes("rgba(0, 0, 0, 0)");
        const isLarge = el.offsetWidth > viewportWidth * 0.5;

        if (isInvisible && isLarge) {
          el.remove();
          log("Killed invisible click-catcher overlay");
        }
      }
    });
  }, 5000); // Throttled to 5 seconds for performance

  // --- 8. One-Click Interaction Shield ---
  let shieldClicks = 0;
  window.handleShieldClick = (shield) => {
    // Immediate deactivation for one-click experience
    shield.style.display = "none";
    shieldClicks = 0;
    log("Shield deactivated. Player accessible.");
  };

  // --- 9. Prevent Unwanted Redirects ---
  window.addEventListener("beforeunload", (e) => {
    if (window.playerStarted) {
      log("Intercepted redirect attempt while playing");
      e.preventDefault();
      e.returnValue = "Do you want to stop the movie?";
      return e.returnValue;
    }
  });

  log("Active & Protected.");
})();
