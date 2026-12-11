export function renderPlayerBox(container) {
  container.innerHTML = `
    <div id="nowPlaying" style="margin-bottom:8px;font-weight:600;">یک شبکه را برای پخش انتخاب کنید</div>
    <video id="video" controls playsinline></video>
    <div class="player-actions">
      <a id="vlcBtn" class="btn vlc" href="#">▶ باز کردن در VLC</a>
      <button id="copyBtn" class="btn secondary" type="button">کپی لینک</button>
      <span id="playerStatus" class="meta"></span>
    </div>
  `;
}

export function renderEventCard(ev, onPlay) {
  const card = document.createElement("div");
  card.className = "card";
  const isLive = ev.status === "live";

  card.innerHTML = `
    <div class="card-top">
      <strong>${ev.title}</strong>
      <span class="badge ${isLive ? "live" : "upcoming"}">${isLive ? "در حال پخش" : "پیش‌رو"}</span>
    </div>
    <div class="meta" style="margin-top:6px;">🕒 کابل: ${ev.kabul_time || "نامشخص"}</div>
    <div class="channels"></div>
  `;

  const box = card.querySelector(".channels");
  for (const ch of (ev.channels || [])) {
    const btn = document.createElement("button");
    btn.className = "ch-btn";
    btn.type = "button";
    btn.textContent = `📺 ${ch.name} (${ch.country || "INT"})`;
    btn.onclick = () => onPlay(ch.name, ch.url);
    box.appendChild(btn);
  }
  return card;
}

export function renderSlideshow(container, liveEvents, onPlay) {
  if (!liveEvents.length) {
    container.innerHTML = `<div class="card">در حال حاضر پخش زنده فعالی برای افغانستان ثبت نشده است.</div>`;
    return;
  }

  let idx = 0;
  function draw() {
    const ev = liveEvents[idx];
    const firstCh = (ev.channels || [])[0];
    container.innerHTML = `
      <div class="slider">
        <span class="badge live">زنده • ${idx + 1} از ${liveEvents.length}</span>
        <h3 style="margin:10px 0 6px;">${ev.title}</h3>
        <div class="meta">🕒 کابل: ${ev.kabul_time || "هم‌اکنون"}</div>
        <div class="slider-controls">
          ${firstCh ? `<button class="btn" id="slidePlayBtn" type="button">▶ پخش (${firstCh.name})</button>` : ""}
          <button class="btn secondary" id="prevBtn" type="button">قبلی</button>
          <button class="btn secondary" id="nextBtn" type="button">بعدی</button>
        </div>
      </div>
    `;
    container.querySelector("#prevBtn").onclick = () => {
      idx = (idx - 1 + liveEvents.length) % liveEvents.length;
      draw();
    };
    container.querySelector("#nextBtn").onclick = () => {
      idx = (idx + 1) % liveEvents.length;
      draw();
    };
    const playBtn = container.querySelector("#slidePlayBtn");
    if (playBtn && firstCh) {
      playBtn.onclick = () => onPlay(firstCh.name, firstCh.url);
    }
  }
  draw();
}
