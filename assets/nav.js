export function initChrome(activePage) {
  if (window.Telegram?.WebApp) {
    Telegram.WebApp.ready();
    Telegram.WebApp.expand();
  }

  const pages = [
    { id: "af", label: "افغانستان", href: "./index.html" },
    { id: "news", label: "اخبار", href: "./news.html" },
    { id: "leagues", label: "۶ لیگ اروپا", href: "./leagues.html" },
    { id: "combat", label: "رزمی جهانی", href: "./combat.html" }
  ];

  const header = document.getElementById("appHeader");
  header.innerHTML = `
    <div class="header-inner">
      <div>
        <strong>🏅 رادار ورزش افغانستان</strong>
        <div class="meta" id="syncMeta">در حال بارگذاری...</div>
      </div>
      <nav class="nav">
        ${pages.map(p => `<a href="${p.href}" class="${p.id === activePage ? "active" : ""}">${p.label}</a>`).join("")}
      </nav>
    </div>
  `;
}

export async function loadSchedule() {
  const res = await fetch("./schedule.json?v=" + Date.now(), { cache: "no-store" });
  const data = await res.json();
  const metaEl = document.getElementById("syncMeta");
  if (metaEl) {
    metaEl.textContent = `آپدیت (کابل): ${data.updated_at_kabul || "-"} | کانال‌ها: ${data.total_sports_channels || 0}`;
  }
  return data;
}
