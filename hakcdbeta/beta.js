(() => {
  "use strict";
  const get = id => document.getElementById(id);
  const root = document.documentElement;

  if (location.origin === "https://pwn2win.com") {
    const visit = new Image();
    visit.referrerPolicy = "strict-origin";
    visit.src = "https://hakcdev.tail52de16.ts.net/hakcdbeta/visit.gif";
  }

  function setupMotion() {
    const motion = get("motion");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const bits = document.createDocumentFragment();
    const hues = ["#60f9ff", "#ffb634", "#f975ed", "#fff7d1"];
    let seed = 23;
    const sample = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 40; n++) {
      const bit = document.createElement("i");
      const star = n % 5 === 0;
      if (star) bit.className = "star";
      bit.style.left = (1 + 97 * sample()) + "%";
      bit.style.top = (3 + 92 * sample()) + "%";
      bit.style.setProperty("--d", (star ? 7 + 7 * sample() : 1 + 2 * sample()) + "px");
      bit.style.setProperty("--c", hues[n % hues.length]);
      bit.style.setProperty("--speed", (3 + 6 * sample()) + "s");
      bit.style.setProperty("--delay", (-9 * sample()) + "s");
      bits.append(bit);
    }
    get("sparkles").append(bits);
    function setPaused(paused) {
      root.classList.toggle("still", paused);
      motion.title = paused ? "Play animations" : "Pause animations";
      motion.setAttribute("aria-label", motion.title);
      motion.querySelector("use").setAttribute("href", paused ? "#play" : "#pause");
      document.dispatchEvent(new CustomEvent("motionchange", {detail: {paused}}));
    }
    motion.addEventListener("click", () => setPaused(!root.classList.contains("still")));
    reduced.addEventListener("change", () => setPaused(reduced.matches));
    setPaused(reduced.matches);
  }

  function setupMenu() {
    const toggle = get("hamburger");
    const nav = get("nav");
    const expanded = () => nav.classList.contains("expanded");
    function expand(open) {
      nav.classList.toggle("expanded", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      if (open) nav.querySelector("a").focus({preventScroll: true});
    }
    toggle.addEventListener("click", () => expand(!expanded()));
    document.addEventListener("click", event => {
      if (expanded() && !toggle.contains(event.target)) expand(false);
    });
    document.addEventListener("focusin", event => {
      if (expanded() && !nav.contains(event.target) && !toggle.contains(event.target)) expand(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && expanded()) {
        expand(false);
        toggle.focus();
      }
    });
    matchMedia("(max-width: 760px)").addEventListener("change", () => expand(false));
  }

  function setupDialogs() {
    const film = get("film");
    const video = film.querySelector("video");
    function lock() {
      document.body.classList.toggle("open", !!document.querySelector("dialog[open]"));
    }
    function show(dialog) {
      dialog.showModal();
      lock();
    }
    for (const dialog of document.querySelectorAll("dialog")) {
      dialog.addEventListener("close", lock);
      dialog.querySelector("[data-dismiss]").addEventListener("click", () => dialog.close());
      dialog.addEventListener("click", event => {
        if (event.target !== dialog) return;
        const {left, right, top, bottom} = dialog.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right ||
            event.clientY < top || event.clientY > bottom) dialog.close();
      });
    }
    get("privacy").addEventListener("click", () => show(get("policy")));
    for (const trigger of document.querySelectorAll("[data-watch]")) {
      trigger.addEventListener("click", () => {
        show(film);
        if (!video.hasAttribute("src")) video.src = video.dataset.video;
        if (video.ended) video.currentTime = 0;
        video.play().catch(() => {
          if (film.open) video.focus();
        });
      });
    }
    film.addEventListener("close", () => video.pause());
  }

  function validEmail(email) {
    const parts = email.split("@");
    if (parts.length !== 2 || email.length > 254) return false;
    const [name, domain] = parts;
    const labels = domain.split(".");
    const last = labels[labels.length - 1];
    return /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}$/i.test(name) &&
      !name.startsWith(".") && !name.endsWith(".") && !name.includes("..") &&
      labels.length > 1 && last.length >= 2 && !/^\d+$/.test(last) &&
      labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
  }

  function setupSignup() {
    const form = get("join");
    const email = get("email");
    const send = get("join-button");
    const caption = send.querySelector("span");
    const initial = caption.textContent;
    const success = get("success");
    const error = get("form-error");
    const demo = location.protocol === "file:" || root.dataset.preview === "true";
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
    const secure = location.protocol === "https:" || (local && location.protocol === "http:");
    const invalid = "Enter a valid email address for your Google Play account.";
    const unavailable = "We couldn't queue your request. Please try again in a moment.";
    if (demo || local) {
      get("helper").textContent = demo
        ? "Preview only. Your email stays on this page."
        : "Local test queue. Use a test address. No invitation will be sent.";
      get("privacy-mode").textContent = demo
        ? "Preview only. This form does not send or save your address."
        : "This local preview stores test addresses on the computer running the demo. It does not send invitations or enroll testers.";
    }

    function report(message = "", field = false) {
      error.textContent = message;
      email.closest(".email").classList.toggle("invalid", field);
      if (field) {
        email.setAttribute("aria-invalid", "true");
        email.focus();
      } else email.removeAttribute("aria-invalid");
    }

    function pending(busy) {
      form.setAttribute("aria-busy", String(busy));
      send.disabled = busy;
      email.readOnly = busy;
      caption.textContent = busy ? "Sending..." : initial;
    }

    function accepted() {
      get("received").textContent = demo ? "Preview only" : local ? "Local test queued" : "Request received";
      get("queued").textContent = demo ? "Nothing was sent or saved. No invite will arrive."
        : local ? "Saved to the local test queue. No invitation will be sent."
        : "Check your inbox to confirm your email. Your request then goes to manual review; an invitation follows if approved and added.";
      form.reset();
      form.hidden = true;
      success.hidden = false;
      success.focus({preventScroll: true});
    }

    email.addEventListener("input", () => report());
    get("again").addEventListener("click", () => {
      success.hidden = true;
      form.hidden = false;
      report();
      email.focus();
    });

    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (send.disabled || form.hidden) return;
      report();
      const value = email.value.trim();
      if (!validEmail(value)) return report(invalid, true);
      if (demo) return accepted();
      if (!secure) return report("Open this page over HTTPS to sign up securely.");
      pending(true);
      const request = new AbortController();
      const timer = setTimeout(() => request.abort(), 10000);
      try {
        const response = await fetch("https://hakcdev.tail52de16.ts.net/hakcdbeta/api/beta/signups", {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          referrerPolicy: "same-origin",
          headers: {"Content-Type": "application/json", "Accept": "application/json"},
          body: JSON.stringify({email: value}),
          signal: request.signal
        });
        if (response.status === 422) return report(invalid, true);
        if (response.status === 429) return report("Signup has reached its limit. Please try again later.");
        if (response.status !== 202 || (await response.json())?.status !== "queued") {
          return report(unavailable);
        }
        accepted();
      } catch (failure) {
        // Top-level form navigation also works when a tailnet device resolves
        // the intake host to a private IP and its browser blocks cross-site fetch.
        if (!local && failure instanceof TypeError && !request.signal.aborted) {
          form.action = "https://hakcdev.tail52de16.ts.net/hakcdbeta/signup";
          form.submit();
          return;
        }
        report(request.signal.aborted
          ? "The request timed out. Please try again."
          : "We couldn't confirm your request. Check your connection and retry.");
      } finally {
        clearTimeout(timer);
        pending(false);
      }
    });
    pending(false);
  }

  setupSignup();
  setupMotion();
  setupMenu();
  setupDialogs();
})();
