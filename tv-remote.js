/* =========================================
   STREAMX - SMART TV MODE
========================================= */

(() => {
  "use strict";

  const ua = navigator.userAgent;

  const isTV =
    /SmartTV|SMART-TV|Tizen|Web0S|webOS|HbbTV|NetCast|BRAVIA|AFT[A-Z0-9]*|Fire TV|Roku|AppleTV|GoogleTV|Android TV|Viera|VIDAA|Hisense/i.test(
      ua,
    );

  const forceTV = sessionStorage.getItem("streamx-tv-test") === "true";
  const isTVActive = isTV || forceTV;

  if (!isTVActive) {
    console.log("StreamX: gewone apparaatmodus");
    return;
  }

  document.body.classList.add("tv-mode");

  console.log(
    forceTV
      ? "📺 StreamX: TV-TESTMODUS actief!"
      : "📺 StreamX: TV-modus actief!",
  );

  const SELECTOR = [
    "button:not(:disabled)",
    "a[href]",
    "input:not(:disabled)",
    "select:not(:disabled)",
    "summary",
    '[tabindex="0"]',
    ".tv-focusable",
  ].join(",");

  function prepareCards() {
    document
      .querySelectorAll(
        ".video-card.uploaded-video-card.film-card, .video-card.series-card",
      )
      .forEach((card) => {
        card.setAttribute("tabindex", "0");
        card.classList.add("tv-focusable");
      });
  }

  function getElements() {
    return [...document.querySelectorAll(SELECTOR)].filter((el) => {
      return (
        el.getClientRects().length > 0 &&
        !el.disabled &&
        !el.closest("[hidden]") &&
        el.getAttribute("aria-hidden") !== "true" &&
        getComputedStyle(el).visibility !== "hidden"
      );
    });
  }

  function moveFocus(direction) {
    const elements = getElements();
    const current = document.activeElement;

    if (!elements.length) return;

    if (!elements.includes(current)) {
      elements[0].focus();
      elements[0].scrollIntoView({
        behavior: "auto",
        block: "nearest",
      });
      return;
    }

    const a = current.getBoundingClientRect();
    const cx = a.left + a.width / 2;
    const cy = a.top + a.height / 2;

    let best = null;
    let bestScore = Infinity;

    elements.forEach((el) => {
      if (el === current) return;

      const b = el.getBoundingClientRect();
      const dx = b.left + b.width / 2 - cx;
      const dy = b.top + b.height / 2 - cy;

      let valid = false;

      if (direction === "up") valid = dy < -5;
      if (direction === "down") valid = dy > 5;
      if (direction === "left") valid = dx < -5;
      if (direction === "right") valid = dx > 5;

      if (!valid) return;

      const vertical = direction === "up" || direction === "down";
      const main = Math.abs(vertical ? dy : dx);
      const cross = Math.abs(vertical ? dx : dy);
      const score = main + cross * 2;

      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    });

    if (best) {
      best.focus();
      best.scrollIntoView({
        behavior: "auto",
        block: "nearest",
        inline: "nearest",
      });

      console.log("StreamX TV-focus:", best);
    }
  }

  document.addEventListener(
    "keydown",
    (event) => {
      const directions = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
      };

      // PIJLTOETSEN
      if (directions[event.key]) {
        const target = event.target;

        // Talenkeuze
        if (target.closest("summary")) {
          event.preventDefault();
          moveFocus(directions[event.key]);
          return;
        }

        // Zoekbalk
        if (target.matches('input[type="text"], input[type="search"]')) {
          const start = target.selectionStart;
          const end = target.selectionEnd;
          const length = target.value.length;

          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            moveFocus(directions[event.key]);
            return;
          }

          if (event.key === "ArrowLeft" && start === 0 && end === 0) {
            event.preventDefault();
            moveFocus("left");
            return;
          }

          if (
            event.key === "ArrowRight" &&
            start === length &&
            end === length
          ) {
            event.preventDefault();
            moveFocus("right");
            return;
          }

          return;
        }

        // VOORTGANGSBALK
        if (target.matches(".video-progress")) {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            moveFocus(directions[event.key]);
          }
          return;
        }

        // TAALKEUZE
        if (target.matches("#language-select")) {
          // Links en rechts: naar een ander onderdeel
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            moveFocus(directions[event.key]);
          }

          // Omhoog en omlaag blijven talen kiezen
          return;
        }

        // Andere invoervelden
        if (target.matches("textarea, select, input")) {
          return;
        }

        event.preventDefault();
        moveFocus(directions[event.key]);
        return;
      }

      // ENTER
      if (event.key === "Enter") {
        const active = document.activeElement;

        if (active.matches("input, textarea, select")) {
          return;
        }

        if (active && active.matches(SELECTOR)) {
          event.preventDefault();
          active.click();
        }

        return;
      }

      // TERUG
      if (
        event.key === "Escape" ||
        event.key === "BrowserBack" ||
        event.key === "GoBack" ||
        event.key === "Backspace"
      ) {
        if (event.target.matches("input, textarea")) {
          return;
        }

        event.preventDefault();
        history.back();
      }
    },
    true,
  );

  prepareCards();

  const observer = new MutationObserver(() => {
    prepareCards();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  console.log("📺 StreamX: TV Remote Support geladen!");
})();
