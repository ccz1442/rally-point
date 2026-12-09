/* 报名表 */
(function () {
  "use strict";
  const B = window.BRAND || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const form = $("#joinForm");
  if (!form) return;

  const msg = $("#formMsg");
  const btn = $("#submitBtn");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function say(text, kind) {
    if (!msg) return;
    msg.innerHTML = text ? `<div class="alert ${kind || ""}">${text}</div>` : "";
  }

  function collect() {
    const fd = new FormData(form);
    const roles = fd.getAll("roles");
    return {
      callsign: (fd.get("callsign") || "").toString().trim(),
      qq: (fd.get("qq") || "").toString().trim(),
      discord: (fd.get("discord") || "").toString().trim(),
      age: parseInt(fd.get("age"), 10) || null,
      hours: (fd.get("hours") || "").toString(),
      availability: (fd.get("availability") || "").toString(),
      roles,
      server: (fd.get("server") || "").toString().trim(),
      message: (fd.get("message") || "").toString().trim(),
      referrer: (fd.get("referrer") || "").toString().trim(),
      website: (fd.get("website") || "").toString().trim(), // 蜜罐
      agree: fd.get("agree") === "on"
    };
  }

  function validate(d) {
    if (d.callsign.length < 1) return "请填呼号。";
    if (d.callsign.length > 24) return "呼号太长了，24 个字以内。";
    if (!/^\d{5,12}$/.test(d.qq)) return "QQ 号看起来不对，5–12 位数字。";
    if (!d.age || d.age < 14 || d.age > 70) return "年龄填 14–70 之间的数字。";
    if (!d.hours) return "选一下游戏时长。";
    if (!d.availability) return "选一下每周能投入的时间。";
    if (!d.roles.length) return "至少选一个常用兵种。";
    if (d.message.length < 10) return "说两句吧，至少 10 个字（写「想变强」不算）。";
    if (!d.agree) return "要先同意队内守则。";
    return "";
  }

  function cardText(d) {
    return [
      `【${B.cn || "集结点"} · 入队报名】`,
      `呼号：${d.callsign}`,
      `QQ：${d.qq}`,
      d.discord ? `Discord：${d.discord}` : "",
      `年龄：${d.age}`,
      `游戏时长：${d.hours}`,
      `每周投入：${d.availability}`,
      `常用兵种：${d.roles.join(" / ")}`,
      d.server ? `常用服：${d.server}` : "",
      d.referrer ? `推荐人：${d.referrer}` : "",
      `介绍：${d.message}`
    ].filter(Boolean).join("\n");
  }

  function done(code, offline, d) {
    const text = cardText(d);
    form.innerHTML = `
      <div class="done">
        <div class="done__mark">
          <svg viewBox="0 0 24 24" fill="none" stroke="#C9A227" stroke-width="2"><path d="m5 13 4 4L19 7"/></svg>
        </div>
        <h2>${offline ? "报名卡已生成" : "报名已提交"}</h2>
        <p>${offline
          ? "当前是静态版站点，没有接后端。把下面的报名卡复制下来，发到 " + (B.qqGroup ? `QQ 群 <b style="color:#C9A227">${esc(B.qqGroup)}</b>` : "队长或队群") + "。"
          : "队列已收到。48 小时内会有人通过 QQ 或 Discord 联系你，注意通过好友申请。"}</p>
        ${code ? `<div class="code">编号 ${esc(code)}</div>` : ""}
        <textarea readonly style="width:100%;min-height:170px;background:rgba(232,223,199,.04);border:1px solid rgba(232,223,199,.16);color:#E8DFC7;padding:14px;font-family:var(--mono);font-size:12px;line-height:1.8;margin-bottom:16px">${esc(text)}</textarea>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button class="btn" type="button" id="copyCard">复制报名卡</button>
          <a class="btn btn--ghost" href="index.html">返回首页</a>
        </div>
        <p style="font-size:11px;margin-top:18px;opacity:.5">${offline ? "接上后端后，这张表会自动入库并出现在管理台。" : "恶意重复提交会被丢弃。"}</p>
      </div>`;
    const copy = $("#copyCard");
    if (copy) copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = "已复制 ✓";
        if (window.Sfx) Sfx.play("ui-confirm", 0.4);
      } catch (e) {
        const ta = form.querySelector("textarea");
        ta.select(); document.execCommand("copy");
        copy.textContent = "已复制 ✓";
      }
    });
    const ta = form.querySelector("textarea");
    if (ta) { ta.focus({ preventScroll: true }); ta.select(); }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = collect();
    if (d.website) return; // 蜜罐命中，静默丢弃

    const err = validate(d);
    if (err) { say(err, "err"); if (window.Sfx) Sfx.play("ui-warn", 0.5); return; }

    btn.disabled = true;
    const old = btn.innerHTML;
    btn.innerHTML = "提交中…";
    say("");

    // 纯静态托管：直接生成报名卡，不去打不存在的接口
    if (window.RP_STATIC) {
      if (window.Sfx) Sfx.play("ui-confirm", 0.5);
      done(null, true, d);
      return;
    }

    try {
      const r = await fetch("api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(d)
      });
      if (r.status === 429) throw new Error("提交太频繁，等一分钟再试。");
      // 静态托管：没有 /api 这个路由
      if ([404, 405, 501, 502, 503].includes(r.status)) { done(null, true, d); return; }
      if (!r.ok) throw new Error("服务器返回 " + r.status);
      const data = await r.json();
      if (!data.ok) throw new Error(data.error || "提交失败");
      if (window.Sfx) Sfx.play("ui-confirm", 0.5);
      done(data.id, false, d);
    } catch (ex) {
      const msg = ex.message || "";
      if (/Failed to fetch|NetworkError|Unexpected token|JSON|Load failed/i.test(msg)) {
        say("没连上报名后端，已为你生成报名卡。", "");
        done(null, true, d);
      } else {
        say(esc(msg || "提交失败，请稍后再试。"), "err");
        btn.disabled = false;
        btn.innerHTML = old;
      }
    }
  });

  // 实时清错误
  form.addEventListener("input", () => { if (msg && msg.innerHTML) say(""); });
})();
