/* Shared character dialogue box and narration strip. */
(function (root) {
  const CHAR_MS = 1000 / 32;
  const START_DELAY_MS = 300;

  function speakerKey(speaker) {
    const key = String(speaker || "pip").toLowerCase();
    if (key.indexOf("baron") >= 0) return "baron";
    if (key.indexOf("grandpa") >= 0) return "grandpa";
    return "pip";
  }

  function speakerName(speaker, name) {
    if (name) return name;
    const key = speakerKey(speaker);
    if (key === "baron") return "Baron Grubbin";
    if (key === "grandpa") return "Grandpa";
    return "Pip";
  }

  function ensureHost(host) {
    if (!host) return document.body;
    host.classList.add("db-dialogue-host");
    return host;
  }

  function clearHost(host) {
    if (!host) return;
    host.querySelectorAll(".db-dialogue, .db-narration").forEach((el) => el.remove());
  }

  function createBox(opts) {
    const box = document.createElement("div");
    box.className = "db-dialogue" + (opts.inline ? " inline" : "");
    box.dataset.speaker = speakerKey(opts.speaker);
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-live", "polite");
    box.innerHTML =
      '<div class="db-name"></div>' +
      '<div class="db-inner"><span class="db-text"></span></div>' +
      '<span class="db-rivet tl"></span><span class="db-rivet tr"></span>' +
      '<span class="db-rivet bl"></span><span class="db-rivet br"></span>' +
      '<span class="db-arrow" aria-hidden="true"></span>';
    box.querySelector(".db-name").textContent = speakerName(opts.speaker, opts.name);
    return box;
  }

  function typeLine(box, text, onDone) {
    const target = box.querySelector(".db-text");
    const arrow = box.querySelector(".db-arrow");
    const chars = Array.from(String(text || ""));
    let index = 0;
    let timer = 0;
    let done = false;

    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      target.textContent = chars.join("");
      arrow.classList.add("show");
      if (onDone) onDone();
    }

    function tick() {
      if (done) return;
      index += 1;
      const shown = chars.slice(0, index);
      target.innerHTML = shown.map((ch, i) => {
        const safe = ch === " " ? "&nbsp;" : ch.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        return i === shown.length - 1 ? '<span class="db-char">' + safe + "</span>" : safe;
      }).join("");
      if (index >= chars.length) finish();
      else timer = setTimeout(tick, CHAR_MS);
    }

    timer = setTimeout(tick, START_DELAY_MS);
    return {
      finish: finish,
      done: function () { return done; }
    };
  }

  function say(opts) {
    const host = ensureHost(opts.host);
    clearHost(host);
    const box = createBox(opts);
    host.appendChild(box);
    const typer = typeLine(box, opts.text, opts.onTyped);
    function onTap(ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (!typer.done()) {
        typer.finish();
        return;
      }
      if (opts.onContinue) opts.onContinue();
    }
    box.addEventListener("pointerup", onTap);
    return {
      el: box,
      finish: typer.finish,
      hide: function () { box.remove(); }
    };
  }

  function narrate(opts) {
    const host = ensureHost(opts.host);
    clearHost(host);
    const strip = document.createElement("div");
    strip.className = "db-narration";
    strip.textContent = opts.text || "";
    host.appendChild(strip);
    return {
      el: strip,
      hide: function () {
        strip.classList.add("out");
        setTimeout(() => strip.remove(), 220);
      }
    };
  }

  root.DownburrowDialogue = { say: say, narrate: narrate, clear: clearHost };
})(typeof window !== "undefined" ? window : globalThis);
