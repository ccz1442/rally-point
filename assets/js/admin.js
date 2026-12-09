/* 管理台 */
(function () {
  "use strict";
  const B = window.BRAND || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $login = $("#login"), $app = $("#app");
  let TOKEN = sessionStorage.getItem("rp-admin") || "";
  const state = { apps: [], members: [], ops: [] };

  function msg(el, text, kind) {
    if (!el) return;
    el.innerHTML = text ? `<div class="alert ${kind || ""}">${esc(text)}</div>` : "";
  }

  async function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    if (TOKEN) opts.headers.Authorization = "Bearer " + TOKEN;
    const r = await fetch(path, opts);
    let data = null;
    try { data = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((data && data.error) || ("HTTP " + r.status));
    return data;
  }

  /* ---------- 登录 ---------- */
  async function tryLogin(token) {
    TOKEN = token;
    const data = await api("api/auth", { method: "POST", body: JSON.stringify({ token }) });
    if (!data || !data.ok) throw new Error("令牌不对");
    sessionStorage.setItem("rp-admin", token);
    showApp();
  }

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const t = $("#token").value.trim();
    const m = $("#loginMsg");
    if (!t) return;
    try { await tryLogin(t); }
    catch (ex) { msg(m, "验证失败：" + ex.message + "。令牌在 data/admin-token.txt。", "err"); }
  });

  function showApp() {
    $login.hidden = true;
    $app.hidden = false;
    loadAll();
  }

  $("#logout").addEventListener("click", () => {
    sessionStorage.removeItem("rp-admin");
    location.reload();
  });

  /* ---------- 加载 ---------- */
  async function loadAll() {
    try {
      const [apps, members, ops] = await Promise.all([
        api("api/applications"), api("api/members"), api("api/ops")
      ]);
      state.apps = apps.items || [];
      state.members = members.items || [];
      state.ops = ops.items || [];
      renderStats();
      renderApps();
      renderMembers();
      renderOps();
      $("#connState").textContent = "已连接";
      $("#connState").className = "pill done";
    } catch (ex) {
      $("#connState").textContent = "连接断开";
      $("#connState").className = "pill rejected";
      if (/401|令牌/.test(ex.message)) {
        sessionStorage.removeItem("rp-admin");
        $app.hidden = true; $login.hidden = false;
      } else {
        msg($("#exportMsg"), "加载失败：" + ex.message, "err");
      }
    }
  }

  $("#refresh").addEventListener("click", loadAll);

  function renderStats() {
    const pending = state.apps.filter((a) => a.status === "new").length;
    const active = state.members.filter((m) => m.status === "active").length;
    const upcoming = state.ops.filter((o) => new Date(o.start_at) > new Date()).length;
    $("#stats").innerHTML = `
      <div><b>${state.apps.length}</b><span>报名总数</span></div>
      <div><b>${pending}</b><span>待审</span></div>
      <div><b>${active}</b><span>现役队员</span></div>
      <div><b>${upcoming}</b><span>未来行动</span></div>`;
    $("#badgeApps").textContent = pending ? `(${pending})` : "";
  }

  const STATUS = { new: "待审", interview: "面试中", accepted: "已通过", rejected: "未通过" };

  function renderApps() {
    const q = ($("#filterQ").value || "").trim().toLowerCase();
    const st = $("#filterStatus").value;
    const rows = state.apps.filter((a) => {
      if (st && a.status !== st) return false;
      if (q && !((a.callsign || "").toLowerCase().includes(q) || (a.qq || "").includes(q))) return false;
      return true;
    });
    const tb = $("#appsTable tbody");
    tb.innerHTML = rows.map((a) => {
      const d = new Date(a.created_at);
      const time = isNaN(d) ? "" : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      let roles = [];
      try { roles = JSON.parse(a.roles || "[]"); } catch (e) {}
      return `<tr data-id="${esc(a.id)}">
        <td style="white-space:nowrap;color:rgba(232,223,199,.5)">${time}</td>
        <td><b>${esc(a.callsign)}</b><div style="font-size:11px;color:rgba(232,223,199,.4)">${esc(a.id)}</div></td>
        <td>QQ ${esc(a.qq)}${a.discord ? `<div style="font-size:11px;color:rgba(232,223,199,.45)">DC ${esc(a.discord)}</div>` : ""}</td>
        <td>${esc(a.age)} 岁<div style="font-size:11px;color:rgba(232,223,199,.45)">${esc(a.hours)} · ${esc(a.availability)}</div></td>
        <td style="font-size:12px;max-width:110px">${roles.map(esc).join(" / ")}</td>
        <td style="max-width:280px;font-size:12px;line-height:1.7">${esc(a.message)}${a.server ? `<div style="color:rgba(232,223,199,.4);margin-top:4px">服：${esc(a.server)}</div>` : ""}${a.referrer ? `<div style="color:rgba(232,223,199,.4)">推荐：${esc(a.referrer)}</div>` : ""}</td>
        <td><span class="pill ${esc(a.status)}">${STATUS[a.status] || esc(a.status)}</span></td>
        <td>
          <select class="mini js-status" data-id="${esc(a.id)}">
            ${Object.keys(STATUS).map((k) => `<option value="${k}" ${k === a.status ? "selected" : ""}>${STATUS[k]}</option>`).join("")}
          </select>
          <button class="mini js-del-app" data-id="${esc(a.id)}" title="删除" style="margin-top:6px;background:none;border:1px solid rgba(198,64,44,.5);color:#C6402C;padding:3px 8px">删</button>
        </td>
      </tr>`;
    }).join("");
    $("#appsEmpty").hidden = rows.length > 0;
    tb.querySelectorAll(".js-status").forEach((s) => {
      s.addEventListener("change", async () => {
        try {
          await api("api/applications/" + encodeURIComponent(s.dataset.id), { method: "PATCH", body: JSON.stringify({ status: s.value }) });
          const item = state.apps.find((x) => x.id === s.dataset.id);
          if (item) item.status = s.value;
          renderStats(); renderApps();
        } catch (ex) { alert("改状态失败：" + ex.message); }
      });
    });
    tb.querySelectorAll(".js-del-app").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("删除这条报名？不可恢复。")) return;
        try {
          await api("api/applications/" + encodeURIComponent(b.dataset.id), { method: "DELETE" });
          state.apps = state.apps.filter((x) => x.id !== b.dataset.id);
          renderStats(); renderApps();
        } catch (ex) { alert("删除失败：" + ex.message); }
      });
    });
  }

  $("#filterStatus").addEventListener("change", renderApps);
  $("#filterQ").addEventListener("input", renderApps);

  function renderMembers() {
    const tb = $("#membersTable tbody");
    tb.innerHTML = state.members.map((m) => `
      <tr>
        <td><b>${esc(m.callsign)}</b></td>
        <td>${esc(m.squad)}</td>
        <td>${esc(m.role)}</td>
        <td><span class="pill ${m.status === "active" ? "done" : "new"}">${m.status === "active" ? "现役" : m.status === "trial" ? "试用" : "预备"}</span></td>
        <td style="color:rgba(232,223,199,.5)">${esc((m.joined_at || "").slice(0, 10))}</td>
        <td><button class="js-del-member" data-id="${esc(m.id)}" style="background:none;border:1px solid rgba(198,64,44,.5);color:#C6402C;padding:3px 8px;font-size:12px">移出</button></td>
      </tr>`).join("");
    $("#membersEmpty").hidden = state.members.length > 0;
    tb.querySelectorAll(".js-del-member").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("从名册移出？")) return;
        try {
          await api("api/members/" + encodeURIComponent(b.dataset.id), { method: "DELETE" });
          state.members = state.members.filter((x) => x.id !== b.dataset.id);
          renderMembers(); renderStats();
        } catch (ex) { alert("移出失败：" + ex.message); }
      });
    });
  }

  $("#memberForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const data = await api("api/members", { method: "POST", body: JSON.stringify(Object.fromEntries(fd)) });
      state.members.push(data.item);
      e.target.reset();
      renderMembers(); renderStats();
    } catch (ex) { alert("添加失败：" + ex.message); }
  });

  function renderOps() {
    const tb = $("#opsTable tbody");
    tb.innerHTML = state.ops.map((o) => {
      const d = new Date(o.start_at);
      const t = isNaN(d) ? o.start_at : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      return `<tr>
        <td style="white-space:nowrap">${esc(t)}</td>
        <td><b>${esc(o.title)}</b></td>
        <td>${esc(o.map || "—")} ${o.mode ? "· " + esc(o.mode) : ""}</td>
        <td><span class="pill ${o.status === "open" ? "done" : "new"}">${o.status === "open" ? "报名中" : "已满"}</span></td>
        <td>
          <button class="js-toggle-op" data-id="${esc(o.id)}" style="background:none;border:1px solid rgba(201,162,39,.5);color:#C9A227;padding:3px 8px;font-size:12px">切换状态</button>
          <button class="js-del-op" data-id="${esc(o.id)}" style="background:none;border:1px solid rgba(198,64,44,.5);color:#C6402C;padding:3px 8px;font-size:12px;margin-left:6px">删</button>
        </td>
      </tr>`;
    }).join("");
    $("#opsEmpty").hidden = state.ops.length > 0;
    tb.querySelectorAll(".js-toggle-op").forEach((b) => {
      b.addEventListener("click", async () => {
        const item = state.ops.find((x) => x.id === b.dataset.id);
        try {
          await api("api/ops/" + encodeURIComponent(b.dataset.id), { method: "PATCH", body: JSON.stringify({ status: item.status === "open" ? "full" : "open" }) });
          item.status = item.status === "open" ? "full" : "open";
          renderOps();
        } catch (ex) { alert("失败：" + ex.message); }
      });
    });
    tb.querySelectorAll(".js-del-op").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm("删除这场行动？")) return;
        try {
          await api("api/ops/" + encodeURIComponent(b.dataset.id), { method: "DELETE" });
          state.ops = state.ops.filter((x) => x.id !== b.dataset.id);
          renderOps(); renderStats();
        } catch (ex) { alert("删除失败：" + ex.message); }
      });
    });
  }

  $("#opForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const obj = Object.fromEntries(fd);
    if (obj.start_at) obj.start_at = new Date(obj.start_at).toISOString();
    try {
      const data = await api("api/ops", { method: "POST", body: JSON.stringify(obj) });
      state.ops.push(data.item);
      e.target.reset();
      renderOps(); renderStats();
    } catch (ex) { alert("添加失败：" + ex.message); }
  });

  /* ---------- 导出 ---------- */
  async function download(path, name) {
    const r = await fetch(path, { headers: { Authorization: "Bearer " + TOKEN } });
    if (!r.ok) { msg($("#exportMsg"), "导出失败：HTTP " + r.status, "err"); return; }
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    msg($("#exportMsg"), "已导出 " + name, "ok");
  }
  $("#exportApps").addEventListener("click", (e) => { e.preventDefault(); download("api/export/applications.csv", "rally-applications.csv"); });
  $("#exportMembers").addEventListener("click", (e) => { e.preventDefault(); download("api/export/members.csv", "rally-members.csv"); });

  $("#seedDemo").addEventListener("click", async () => {
    if (!confirm("写入示例名册与行动？不会覆盖已有数据。")) return;
    try { const d = await api("api/demo/seed", { method: "POST" }); msg($("#exportMsg"), `已写入示例：${d.members} 名队员、${d.ops} 场行动。`, "ok"); loadAll(); }
    catch (ex) { msg($("#exportMsg"), "失败：" + ex.message, "err"); }
  });
  $("#clearDemo").addEventListener("click", async () => {
    if (!confirm("清空所有示例数据（只删 is_demo=1 的记录）？")) return;
    try { const d = await api("api/demo/clear", { method: "POST" }); msg($("#exportMsg"), `已清空示例数据：${d.members} 名队员、${d.ops} 场行动。`, "ok"); loadAll(); }
    catch (ex) { msg($("#exportMsg"), "失败：" + ex.message, "err"); }
  });

  /* ---------- 自动登录 ---------- */
  if (TOKEN) { tryLogin(TOKEN).catch(() => { sessionStorage.removeItem("rp-admin"); TOKEN = ""; }); }
})();
