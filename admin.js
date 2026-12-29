const $ = (id) => document.getElementById(id);

const state = {
  data: null,
  tab: "config",
};

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

const fmtNum = (n) => Math.round(Number(n) || 0).toLocaleString("vi-VN");
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString("vi-VN") : "—");

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  $("toast-region").appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Có lỗi xảy ra.");
    err.status = res.status;
    throw err;
  }
  return data;
}

function showTab(name) {
  state.tab = name;
  document.querySelectorAll(".admin-tabs [data-tab]").forEach((b) => {
    b.classList.toggle("down", b.dataset.tab === name);
  });
  for (const t of ["config", "exports", "sounds"]) {
    $(`panel-${t}`).hidden = t !== name;
  }
}

function renderStats() {
  const { stats } = state.data;
  $("stat-total").textContent = fmtNum(stats.totalExports);
  $("stat-pro").textContent = fmtNum(stats.proExports);
  $("stat-free").textContent = fmtNum(stats.freeExports);
  $("stat-sounds").textContent = fmtNum(stats.localSounds);
}

function renderConfig() {
  const { config } = state.data;
  $("cfg-listens").checked = Boolean(config.listens);
  $("cfg-aiLyrics").checked = Boolean(config.aiLyrics);
  $("cfg-allowCustomWatermark").checked = Boolean(config.allowCustomWatermark);
  $("cfg-watermarkText").value = config.watermarkText ?? "made with lyriccode.vn";
  $("cfg-upstreamMode").value = config.upstreamMode || "hybrid";
  $("cfg-newAdminPassword").value = "";
}

function renderExports() {
  const expList = $("exports-list");
  const exports = state.data.exports;
  if (!exports.length) {
    expList.innerHTML = `<div class="empty-state">Chưa có lượt xuất video nào.</div>`;
    return;
  }
  expList.replaceChildren(
    ...exports.map((e) => {
      const card = document.createElement("div");
      card.className = "row-card";
      card.innerHTML = `
        <div class="row-top">
          <div class="row-main">
            <strong>${esc(e.resolution)}</strong>
            <span class="status-tag status-${esc(e.status)}">${esc(e.status)}</span>
            <span class="muted">${e.durationSeconds}s · ${esc(e.theme)}</span>
          </div>
          <div class="row-actions">
            <span class="muted">${esc(fmtTime(e.createdAt))}</span>
            <button class="key small danger-key btn-del-exp" type="button">Xoá</button>
          </div>
        </div>
      `;
      card.querySelector(".btn-del-exp").onclick = async () => {
        await api(`/api/admin/exports/${encodeURIComponent(e.id)}`, { method: "DELETE" });
        toast("Đã xoá lịch sử lượt xuất.");
        await refresh();
      };
      return card;
    }),
  );
}

function renderSounds() {
  const sList = $("sounds-list");
  const sounds = state.data.sounds;
  if (!sounds.length) {
    sList.innerHTML = `<div class="empty-state">Chưa có âm thanh nào lưu cục bộ (chế độ Hybrid đọc từ máy chủ gốc).</div>`;
    return;
  }
  sList.replaceChildren(
    ...sounds.map((s) => {
      const card = document.createElement("div");
      card.className = "row-card";
      card.innerHTML = `
        <div class="row-top">
          <div class="row-main">
            <strong>${esc(s.sound)}</strong>
            <span>${esc(s.title || "Không tên")} — ${esc(s.artist || "")}</span>
            <span class="muted">${(s.lines || []).length} câu</span>
          </div>
          <div class="row-actions">
            <button class="key small danger-key btn-del-sound" type="button">Xoá</button>
          </div>
        </div>
      `;
      card.querySelector(".btn-del-sound").onclick = async () => {
        await api(`/api/admin/sounds/${encodeURIComponent(s.sound)}`, { method: "DELETE" });
        toast(`Đã xoá âm thanh ${s.sound}`);
        await refresh();
      };
      return card;
    }),
  );
}

async function refresh() {
  state.data = await api("/api/admin/state");
  renderStats();
  renderConfig();
  renderExports();
  renderSounds();
}

function setLoggedIn(on) {
  $("admin-gate").hidden = on;
  $("admin-app").hidden = !on;
  $("btn-go-studio").hidden = !on;
  $("btn-refresh").hidden = !on;
  $("btn-admin-logout").hidden = !on;
}

const nextPath = new URLSearchParams(location.search).get("next");

$("admin-login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("gate-error").hidden = true;
  try {
    await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ password: $("admin-password-input").value }),
    });
    $("admin-password-input").value = "";
    if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
      location.href = nextPath;
      return;
    }
    setLoggedIn(true);
    await refresh();
  } catch (err) {
    $("gate-error").textContent = err.message;
    $("gate-error").hidden = false;
  }
});

$("btn-admin-logout").addEventListener("click", async () => {
  await api("/api/admin/logout", { method: "POST" }).catch(() => {});
  setLoggedIn(false);
});

$("btn-refresh").addEventListener("click", () => refresh().then(() => toast("Đã cập nhật dữ liệu mới nhất.")));

document.querySelectorAll(".admin-tabs [data-tab]").forEach((b) => {
  b.addEventListener("click", () => showTab(b.dataset.tab));
});

$("config-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    listens: $("cfg-listens").checked,
    aiLyrics: $("cfg-aiLyrics").checked,
    allowCustomWatermark: $("cfg-allowCustomWatermark").checked,
    watermarkText: $("cfg-watermarkText").value.trim(),
    upstreamMode: $("cfg-upstreamMode").value,
  };
  const newPass = $("cfg-newAdminPassword").value.trim();
  if (newPass) payload.newAdminPassword = newPass;
  try {
    await api("/api/admin/config", { method: "PUT", body: JSON.stringify(payload) });
    toast("Đã lưu cấu hình!");
    await refresh();
  } catch (err) {
    toast(err.message);
  }
});

(async () => {
  const { authenticated } = await api("/api/admin/me").catch(() => ({ authenticated: false }));
  if (authenticated) {
    setLoggedIn(true);
    await refresh();
  } else {
    setLoggedIn(false);
  }
})();
