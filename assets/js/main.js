/* 集结点 · 主脚本：启动 / 音效 / 导航 / 动效 / 战术地图 */
(function () {
  "use strict";

  const B = window.BRAND || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = matchMedia("(max-width: 760px)").matches;
  // 纯静态托管（无后端）时不打 API，避免控制台 404
  const STATIC_HOST = location.protocol === "file:" ||
    /(^|\.)(github\.io|pages\.dev|netlify\.app|vercel\.app)$/.test(location.hostname);
  window.RP_STATIC = STATIC_HOST;

  /* ------------------------------------------------------------------ */
  /* 品牌注入                                                            */
  /* ------------------------------------------------------------------ */
  function applyBrand() {
    $$("[data-brand]").forEach((el) => {
      const k = el.getAttribute("data-brand");
      if (B[k] != null && B[k] !== "") el.textContent = B[k];
    });
    $$("[data-brand-html]").forEach((el) => {
      const k = el.getAttribute("data-brand-html");
      if (B[k]) el.innerHTML = B[k];
    });
    $$("[data-link]").forEach((el) => {
      const k = el.getAttribute("data-link");
      const v = B[k];
      if (v) { el.href = v; el.hidden = false; }
      else { el.hidden = true; }
    });
    $$("[data-fallback]").forEach((el) => {
      const k = el.getAttribute("data-fallback");
      el.hidden = !!B[k];
    });
    // QQ 群：点一下复制群号
    $$("[data-copy-qq]").forEach((el) => {
      const v = B.qqGroup;
      if (!v) { el.hidden = true; return; }
      el.hidden = false;
      const label = el.querySelector("[data-qq-label]");
      const hint = el.querySelector("[data-qq-hint]");
      if (label) label.textContent = "QQ 群 · " + v;
      el.addEventListener("click", async () => {
        let ok = true;
        try { await navigator.clipboard.writeText(v); }
        catch (e) {
          try {
            const ta = document.createElement("textarea");
            ta.value = v; ta.style.position = "fixed"; ta.style.opacity = "0";
            document.body.appendChild(ta); ta.select();
            ok = document.execCommand("copy"); ta.remove();
          } catch (e2) { ok = false; }
        }
        if (hint) {
          const old = hint.textContent;
          hint.textContent = ok ? "已复制 ✓" : "手动复制：" + v;
          setTimeout(() => { hint.textContent = old; }, 2200);
        }
        Sfx.play("ui-confirm", 0.4);
      });
    });
    $$("[data-qq-note]").forEach((el) => { el.hidden = !B.qqGroup; });
    $$("[data-quotes]").forEach((box) => {
      if (!Array.isArray(B.quotes)) return;
      box.innerHTML = B.quotes.map((q) => `
        <figure class="quote" data-reveal>
          <p>${esc(q.t)}</p>
          <cite>${esc(q.s)}</cite>
        </figure>`).join("");
    });
    document.title = document.title.replace("{cn}", B.cn || "").replace("{en}", B.en || "");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  /* ------------------------------------------------------------------ */
  /* 音效                                                                */
  /* ------------------------------------------------------------------ */
  const Sfx = {
    ctx: null, master: null, buffers: {}, muted: false, ambient: null,
    ready: false, loading: null, failed: [],
    names: ["ui-click", "ui-confirm", "ui-warn", "radio-static",
            "explosion-far", "sweep", "type-tick", "metal-clank", "ambient-drone"],
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    },
    async loadOne(name) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      try {
        const r = await fetch("assets/audio/" + name + ".mp3", { signal: ctrl.signal });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const ab = await r.arrayBuffer();
        this.buffers[name] = await this.ctx.decodeAudioData(ab);
      } catch (e) {
        this.failed.push(name);
      } finally {
        clearTimeout(timer);
      }
    },
    /* 页面一打开就预取（此时 AudioContext 是 suspended，不响也不违规），
       等用户第一次点屏幕再 resume，省掉点击后的等待 */
    load() {
      this.init();
      if (!this.ctx) return Promise.resolve();
      if (this.ready) return Promise.resolve();
      if (this.loading) return this.loading;
      this.loading = (async () => {
        const fx = this.names.filter((n) => n !== "ambient-drone");
        await Promise.all(fx.map((n) => this.loadOne(n)));
        // 环境音最大，放最后
        if (!this.buffers["ambient-drone"] && !this.failed.includes("ambient-drone")) {
          await this.loadOne("ambient-drone");
        }
        this.ready = this.names.every((n) => this.buffers[n] || this.failed.includes(n));
        this.loading = null;
        if (!this.muted) this.startAmbient();
      })();
      return this.loading;
    },
    play(name, vol, rate) {
      if (this.muted || !this.ctx || !this.buffers[name]) return;
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = this.buffers[name];
      src.playbackRate.value = rate || 1;
      g.gain.value = vol == null ? 0.6 : vol;
      src.connect(g).connect(this.master);
      src.start();
    },
    startAmbient() {
      if (this.ambient || !this.ctx || !this.buffers["ambient-drone"] || this.muted) return;
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = this.buffers["ambient-drone"];
      src.loop = true;
      g.gain.value = 0.0001;
      src.connect(g).connect(this.master);
      src.start();
      g.gain.exponentialRampToValueAtTime(0.32, this.ctx.currentTime + 2.5);
      this.ambient = { src, g };
    },
    stopAmbient() {
      if (!this.ambient) return;
      const { src, g } = this.ambient;
      try {
        g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.6);
        setTimeout(() => { try { src.stop(); } catch (e) {} }, 700);
      } catch (e) {}
      this.ambient = null;
    },
    async enable() {
      this.muted = false;
      this.init();
      this.resume();
      if (!this.ready) await this.load();
      if (!this.buffers["ambient-drone"] && !this.failed.includes("ambient-drone")) {
        await this.loadOne("ambient-drone");
      }
      this.startAmbient();
      this.play("ui-confirm", 0.4);
    },
    disable() {
      this.muted = true;
      this.stopAmbient();
    },
    resume() {
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    }
  };
  window.Sfx = Sfx;

  /* ------------------------------------------------------------------ */
  /* 启动遮罩                                                            */
  /* ------------------------------------------------------------------ */
  const boot = $("#boot");
  function runBoot() {
    if (!boot) return;
    if (sessionStorage.getItem("rp-booted") === "1") { boot.remove(); return; }
    const log = $("#bootLog"), bar = $("#bootBar"), btn = $("#bootEnter");
    const lines = [
      ["建立战术链路", "OK"],
      ["校验身份凭证", "OK"],
      ["同步作战文件", "OK"],
      ["接入无线电", "READY"]
    ];
    let i = 0;
    const tick = () => {
      if (i < lines.length) {
        log.innerHTML += `<div>&gt; ${lines[i][0]} <b>[${lines[i][1]}]</b></div>`;
        if (bar) bar.style.width = ((i + 1) / lines.length * 100) + "%";
        i++;
        setTimeout(tick, reduced ? 60 : 320);
      } else if (btn) {
        btn.disabled = false;
        btn.focus({ preventScroll: true });
      }
    };
    setTimeout(tick, 260);
    if (btn) {
      btn.addEventListener("click", async () => {
        sessionStorage.setItem("rp-booted", "1");
        btn.disabled = true;
        Sfx.init();
        Sfx.resume();
        await Sfx.load();
        Sfx.play("radio-static", 0.5);
        Sfx.startAmbient();
        boot.classList.add("hide");
        setTimeout(() => boot.remove(), 700);
        document.dispatchEvent(new CustomEvent("rp:enter"));
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* 导航                                                                */
  /* ------------------------------------------------------------------ */
  function nav() {
    const el = $(".nav");
    const progress = $(".progress");
    const onScroll = () => {
      const y = window.scrollY;
      if (el) el.classList.toggle("scrolled", y > 24);
      if (progress) {
        const h = document.documentElement.scrollHeight - innerHeight;
        progress.style.width = (h > 0 ? (y / h) * 100 : 0) + "%";
      }
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const burger = $("#burger"), menu = $("#menu");
    const close = () => {
      if (!menu) return;
      menu.classList.remove("open");
      document.body.classList.remove("lock");
      if (burger) burger.setAttribute("aria-expanded", "false");
    };
    if (burger && menu) {
      burger.addEventListener("click", () => {
        const open = !menu.classList.contains("open");
        menu.classList.toggle("open", open);
        document.body.classList.toggle("lock", open);
        burger.setAttribute("aria-expanded", String(open));
        Sfx.play("ui-click", 0.5);
        if (open) $$(".menu__link", menu).forEach((a, i) => {
          a.style.transitionDelay = (60 + i * 45) + "ms";
        });
      });
      $$("a", menu).forEach((a) => a.addEventListener("click", close));
      addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    }

    const sound = $("#sound");
    if (sound) {
      sound.addEventListener("click", async () => {
        if (Sfx.muted) await Sfx.enable();
        else Sfx.disable();
        setSoundUI(Sfx.muted);
      });
    }
  }

  function setSoundUI(muted) {
    const sound = $("#sound");
    if (!sound) return;
    sound.setAttribute("aria-pressed", String(!muted));
    sound.classList.toggle("off", muted);
    sound.title = muted ? "开启音效" : "静音";
    const on = $("#icoSoundOn"), off = $("#icoSoundOff");
    if (on) on.style.display = muted ? "none" : "";
    if (off) off.style.display = muted ? "" : "none";
  }

  /* ------------------------------------------------------------------ */
  /* 揭示 / 计数                                                          */
  /* ------------------------------------------------------------------ */
  function reveals() {
    const els = $$("[data-reveal]");
    if (!("IntersectionObserver" in window) || reduced) {
      els.forEach((e) => e.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add("in");
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach((e, i) => {
      if (!e.style.getPropertyValue("--d") && e.hasAttribute("data-delay")) {
        e.style.setProperty("--d", e.getAttribute("data-delay") + "ms");
      }
      io.observe(e);
    });
  }

  function counters() {
    const els = $$("[data-count]");
    if (!els.length) return;
    const run = (el) => {
      const target = parseFloat(el.getAttribute("data-count"));
      if (isNaN(target)) return;
      if (reduced) { el.textContent = target; return; }
      const dur = 1400, t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        const e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * e);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { run(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.4 });
    els.forEach((e) => io.observe(e));
  }

  /* ------------------------------------------------------------------ */
  /* 点击音                                                              */
  /* ------------------------------------------------------------------ */
  function clickSfx() {
    document.addEventListener("pointerdown", (e) => {
      const t = e.target.closest("a, button, .chip, .tab, .op");
      if (!t) return;
      Sfx.resume();
      if (!Sfx.ready) return;
      if (t.matches(".btn--primary, [type=submit]")) Sfx.play("ui-confirm", 0.35);
      else if (t.matches("a, button, .tab")) Sfx.play("ui-click", 0.42);
      else Sfx.play("type-tick", 0.25);
    }, { passive: true });
  }

  /* ------------------------------------------------------------------ */
  /* 战术地图                                                            */
  /* ------------------------------------------------------------------ */
  function field() {
    const cv = $("#field");
    if (!cv || reduced) return;
    const ctx = cv.getContext("2d", { alpha: true });
    let W = 0, H = 0, DPR = 1, staticLayer = null, t0 = performance.now();
    let units = [], pings = [], lastPing = 0;

    function rngFactory(seed) {
      let s = seed >>> 0;
      return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }
    const rnd = rngFactory(20261209);

    function buildStatic() {
      const c = document.createElement("canvas");
      c.width = W * DPR; c.height = H * DPR;
      const g = c.getContext("2d");
      g.scale(DPR, DPR);

      // 底色
      const grad = g.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#191b13");
      grad.addColorStop(.55, "#14150f");
      grad.addColorStop(1, "#101109");
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);

      // 网格
      g.lineWidth = 1;
      for (let x = 0; x <= W; x += 64) {
        g.strokeStyle = "rgba(232,223,199,.05)";
        g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke();
      }
      for (let y = 0; y <= H; y += 64) {
        g.strokeStyle = "rgba(232,223,199,.05)";
        g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke();
      }
      // 主网格
      g.strokeStyle = "rgba(232,223,199,.09)";
      for (let x = 0; x <= W; x += 320) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke(); }
      for (let y = 0; y <= H; y += 320) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke(); }

      // 等高线：正弦叠加
      const rows = Math.round(H / 34) + 6;
      for (let i = 0; i < rows; i++) {
        const base = i * 34 - 40;
        g.beginPath();
        for (let x = -20; x <= W + 20; x += 14) {
          const y = base
            + Math.sin(x * 0.006 + i * 0.7) * 16
            + Math.sin(x * 0.013 + i * 0.31) * 9
            + Math.cos(x * 0.0021 + i) * 22;
          if (x === -20) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.strokeStyle = i % 4 === 0 ? "rgba(143,179,90,.13)" : "rgba(185,168,124,.075)";
        g.lineWidth = i % 4 === 0 ? 1.1 : .7;
        g.stroke();
      }

      // 山丘闭合等高线
      for (let h = 0; h < 4; h++) {
        const cx = (0.12 + rnd() * 0.76) * W;
        const cy = (0.1 + rnd() * 0.7) * H;
        const rings = 6 + Math.floor(rnd() * 3);
        for (let r = 1; r <= rings; r++) {
          const rad = r * (22 + rnd() * 6);
          g.beginPath();
          for (let a = 0; a <= Math.PI * 2 + .1; a += .18) {
            const wobble = 1 + Math.sin(a * 3 + h) * .13 + Math.cos(a * 5 + r) * .06;
            const x = cx + Math.cos(a) * rad * 1.35 * wobble;
            const y = cy + Math.sin(a) * rad * .82 * wobble;
            if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.strokeStyle = "rgba(185,168,124,.075)";
          g.lineWidth = .8;
          g.stroke();
        }
      }

      // 道路
      const roads = [
        [[-40, H * .72], [W * .18, H * .62], [W * .34, H * .68], [W * .52, H * .48], [W * .72, H * .55], [W + 40, H * .38]],
        [[W * .06, H + 40], [W * .16, H * .8], [W * .3, H * .74], [W * .44, H * .58], [W * .6, H * .3], [W * .74, -40]]
      ];
      roads.forEach((r, idx) => {
        g.beginPath();
        r.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
        g.setLineDash(idx ? [3, 9] : [12, 10]);
        g.strokeStyle = idx ? "rgba(201,162,39,.16)" : "rgba(201,162,39,.28)";
        g.lineWidth = idx ? 1 : 1.4;
        g.stroke();
        g.setLineDash([]);
        return r;
      });

      // 坐标标注
      g.font = "9px Consolas, monospace";
      g.fillStyle = "rgba(232,223,199,.16)";
      for (let x = 0, i = 0; x < W; x += 320, i++) {
        g.fillText(String.fromCharCode(65 + (i % 6)) + (i + 3), x + 6, 14);
        g.fillText(String.fromCharCode(65 + (i % 6)) + (i + 3), x + 6, H - 8);
      }

      staticLayer = c;
    }

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * DPR);
      cv.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      buildStatic();
      seedUnits();
    }

    function seedUnits() {
      const paths = [
        [[-40, H * .72], [W * .18, H * .62], [W * .34, H * .68], [W * .52, H * .48], [W * .72, H * .55], [W + 40, H * .38]],
        [[W * .06, H + 40], [W * .16, H * .8], [W * .3, H * .74], [W * .44, H * .58], [W * .6, H * .3], [W * .74, -40]],
        [[-40, H * .3], [W * .22, H * .36], [W * .45, H * .3], [W * .66, H * .34], [W + 40, H * .2]]
      ];
      units = [];
      const n = isMobile ? 5 : 9;
      for (let i = 0; i < n; i++) {
        units.push({
          path: paths[i % paths.length],
          t: rnd(),
          speed: 0.012 + rnd() * 0.016,
          kind: i % 3,
          size: 4 + rnd() * 3
        });
      }
    }

    function pointOn(path, t) {
      // 按折线长度取点
      let total = 0;
      const segs = [];
      for (let i = 0; i < path.length - 1; i++) {
        const dx = path[i + 1][0] - path[i][0], dy = path[i + 1][1] - path[i][1];
        const l = Math.hypot(dx, dy);
        segs.push(l); total += l;
      }
      let d = t * total;
      for (let i = 0; i < segs.length; i++) {
        if (d <= segs[i]) {
          const k = segs[i] ? d / segs[i] : 0;
          return {
            x: path[i][0] + (path[i + 1][0] - path[i][0]) * k,
            y: path[i][1] + (path[i + 1][1] - path[i][1]) * k,
            a: Math.atan2(path[i + 1][1] - path[i][1], path[i + 1][0] - path[i][0])
          };
        }
        d -= segs[i];
      }
      const last = path[path.length - 1];
      return { x: last[0], y: last[1], a: 0 };
    }

    function draw(now) {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      if (staticLayer) ctx.drawImage(staticLayer, 0, 0, W, H);

      // 雷达
      const rx = W * 0.72, ry = H * 0.38, rr = Math.min(W, H) * 0.3;
      ctx.save();
      ctx.strokeStyle = "rgba(143,179,90,.12)";
      ctx.lineWidth = 1;
      [0.33, 0.66, 1].forEach((k) => {
        ctx.beginPath(); ctx.arc(rx, ry, rr * k, 0, Math.PI * 2); ctx.stroke();
      });
      const ang = (t * 0.55) % (Math.PI * 2);
      const grad = ctx.createConicGradient ? ctx.createConicGradient(ang, rx, ry) : null;
      if (grad) {
        grad.addColorStop(0, "rgba(143,179,90,.11)");
        grad.addColorStop(0.12, "rgba(143,179,90,.015)");
        grad.addColorStop(1, "rgba(143,179,90,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = "rgba(143,179,90,.35)";
      ctx.beginPath(); ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(ang) * rr, ry + Math.sin(ang) * rr); ctx.stroke();
      ctx.restore();

      // 单位
      units.forEach((u) => {
        u.t += u.speed * 0.006;
        if (u.t > 1) u.t = 0;
        const p = pointOn(u.path, u.t);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.fillStyle = u.kind === 0 ? "rgba(232,223,199,.75)" : u.kind === 1 ? "rgba(201,162,39,.85)" : "rgba(143,179,90,.7)";
        ctx.beginPath();
        if (u.kind === 0) {
          ctx.moveTo(u.size, 0); ctx.lineTo(-u.size * .7, u.size * .62); ctx.lineTo(-u.size * .4, 0); ctx.lineTo(-u.size * .7, -u.size * .62);
        } else if (u.kind === 1) {
          ctx.moveTo(0, -u.size); ctx.lineTo(u.size, 0); ctx.lineTo(0, u.size); ctx.lineTo(-u.size, 0);
        } else {
          ctx.rect(-u.size * .6, -u.size * .6, u.size * 1.2, u.size * 1.2);
        }
        ctx.closePath(); ctx.fill();
        ctx.restore();

        // 尾迹
        ctx.beginPath();
        const back = pointOn(u.path, Math.max(0, u.t - 0.035));
        ctx.moveTo(p.x, p.y); ctx.lineTo(back.x, back.y);
        ctx.strokeStyle = "rgba(201,162,39,.18)"; ctx.lineWidth = 1; ctx.stroke();
      });

      // 脉冲
      if (now - lastPing > 2200 && pings.length < 4) {
        lastPing = now;
        pings.push({ x: W * (0.18 + Math.random() * 0.6), y: H * (0.2 + Math.random() * 0.55), t: 0 });
      }
      pings = pings.filter((p) => p.t < 1);
      pings.forEach((p) => {
        p.t += 0.012;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8 + p.t * 42, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(198,64,44,${0.5 * (1 - p.t)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      });

      // 扫描线
      const sy = ((t * 26) % (H + 120)) - 60;
      const lg = ctx.createLinearGradient(0, sy - 40, 0, sy + 40);
      lg.addColorStop(0, "rgba(232,223,199,0)");
      lg.addColorStop(.5, "rgba(232,223,199,.045)");
      lg.addColorStop(1, "rgba(232,223,199,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(0, sy - 40, W, 80);

      raf = requestAnimationFrame(draw);
    }

    let raf = 0;
    const start = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
    const stop = () => cancelAnimationFrame(raf);

    resize();
    start();
    let rz;
    addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { resize(); }, 180); });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop(); else start();
    });
  }

  /* ------------------------------------------------------------------ */
  /* 行动数据                                                            */
  /* ------------------------------------------------------------------ */
  async function loadOps() {
    const box = $("[data-ops]");
    if (!box || STATIC_HOST) return;
    try {
      const r = await fetch("api/site", { headers: { Accept: "application/json" } });
      if (!r.ok) return;
      const data = await r.json();
      if (data.stats) {
        $$("[data-stat]").forEach((el) => {
          const k = el.getAttribute("data-stat");
          if (data.stats[k] != null) el.setAttribute("data-count", data.stats[k]);
        });
      }
      if (Array.isArray(data.ops) && data.ops.length) {
        box.innerHTML = data.ops.map((o) => {
          const d = new Date(o.start_at);
          const day = String(d.getDate()).padStart(2, "0");
          const mon = (d.getMonth() + 1) + "月";
          const meta = [o.map, o.mode, o.note].filter(Boolean).join(" · ");
          return `<a class="op" href="join.html">
            <div class="op__date"><b>${day}</b><span>${mon}</span></div>
            <div><h4>${esc(o.title)}</h4><p>${esc(meta)}</p></div>
            <span class="op__tag ${o.status === "open" ? "live" : "full"}">${o.status === "open" ? "报名中" : "已满员"}</span>
          </a>`;
        }).join("");
      }
    } catch (e) { /* 静态兜底 */ }
  }

  /* ------------------------------------------------------------------ */
  /* 启动                                                                */
  /* ------------------------------------------------------------------ */
  function init() {
    applyBrand();
    // 首屏入场：放行遮罩后
    const enter = () => document.body.classList.add("entered");
    if (!document.getElementById("boot") || sessionStorage.getItem("rp-booted") === "1") enter();
    document.addEventListener("rp:enter", enter);
    nav();
    reveals();
    counters();
    clickSfx();
    field();
    loadOps();
    runBoot();
    // 预取音效（AudioContext 挂起状态，不违规），首次点击再 resume
    Sfx.init();
    Sfx.load();
    // 已进过站（无启动页）：默认静音，等用户点喇叭
    if (!document.getElementById("boot")) {
      Sfx.muted = true;
      setSoundUI(true);
    }
    // 揭示在品牌注入后重新扫描一次
    setTimeout(reveals, 0);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
