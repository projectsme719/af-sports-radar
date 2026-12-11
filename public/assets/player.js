export function createPlayer() {
  const video = document.getElementById("video");
  const nowPlaying = document.getElementById("nowPlaying");
  const statusEl = document.getElementById("playerStatus");
  const vlcBtn = document.getElementById("vlcBtn");
  const copyBtn = document.getElementById("copyBtn");

  let currentUrl = "";
  let hls = null;

  function showVlc(msg) {
    statusEl.textContent = msg || "پخش وب ناموفق بود؛ از VLC استفاده کنید.";
    if (currentUrl) {
      vlcBtn.href = "vlc://" + currentUrl;
      vlcBtn.classList.add("show");
    }
  }

  function play(name, url) {
    currentUrl = url;
    nowPlaying.textContent = "در حال پخش: " + name;
    statusEl.textContent = "اتصال به استریم...";
    vlcBtn.classList.remove("show");

    if (hls) {
      hls.destroy();
      hls = null;
    }

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      video.play().catch(() => showVlc("پخش مستقیم در مرورگر انجام نشد."));
    } else if (window.Hls && Hls.isSupported()) {
      hls = new Hls();
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) showVlc("خطای شبکه یا محدودیت پخش در وب.");
      });
    } else {
      showVlc("پخش‌کننده مرورگر پشتیبانی نمی‌شود.");
    }
  }

  video.addEventListener("error", () => showVlc("پخش در وب ممکن نشد."));
  copyBtn.addEventListener("click", () => {
    if (currentUrl) navigator.clipboard.writeText(currentUrl);
  });

  return { play };
}
