const urutanHari = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const namaHari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const namaBulan = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const MENIT_REMINDER = 10;

const state = {
  kunciKartu: null,
  timerPerubahan: null,
  timerRealtime: null,
  hasilSekarang: null,
  filterJadwal: "semua",
  notifAktif: false,
  notifTerkirim: new Set(),
  swRegistration: null,
  installPrompt: null,
  cariTeks: "",
  indexEdit: null,
  mkDetail: null,
  undo: { mk: null, index: null, timer: null }
};

// ---------- Utilitas ----------

function jamKeMenit(jam) {
  const [h, m] = jam.split(":").map(Number);
  return h * 60 + m;
}

function hariIni() {
  return namaHari[new Date().getDay()];
}

function menitSekarang() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function selisihHariKe(hariTarget) {
  const iSekarang = urutanHari.indexOf(hariIni());
  const iTarget = urutanHari.indexOf(hariTarget);
  return (iTarget - iSekarang + 7) % 7;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeHref(url) {
  if (!url) return "";
  const s = String(url).trim();
  if (!/^https?:\/\//i.test(s)) return "";
  return s.replace(/"/g, "%22");
}

function formatDurasiSingkat(ms) {
  if (typeof ms !== "number" || !isFinite(ms)) return "sekarang";
  if (ms <= 0) return "sekarang";
  const totalMenit = Math.floor(ms / 60000);
  const hari = Math.floor(totalMenit / 1440);
  const jam = Math.floor((totalMenit % 1440) / 60);
  const menit = totalMenit % 60;

  const bagian = [];
  if (hari > 0) bagian.push(`${hari} hari`);
  if (jam > 0) bagian.push(`${jam} jam`);
  if (menit > 0 && hari === 0) bagian.push(`${menit} menit`);
  if (bagian.length === 0) bagian.push("kurang dari 1 menit");

  return bagian.slice(0, 2).join(" ");
}

function formatDurasi(ms) {
  if (typeof ms !== "number" || !isFinite(ms)) return "sekarang";
  if (ms <= 0) return "sekarang";
  const totalDetik = Math.floor(ms / 1000);
  const hari = Math.floor(totalDetik / 86400);
  const jam = Math.floor((totalDetik % 86400) / 3600);
  const menit = Math.floor((totalDetik % 3600) / 60);
  const detik = totalDetik % 60;

  const bagian = [];
  if (hari > 0) bagian.push(`${hari} hari`);
  if (jam > 0 || hari > 0) bagian.push(`${jam} jam`);
  if (menit > 0 || jam > 0 || hari > 0) bagian.push(`${menit} menit`);
  bagian.push(`${detik} detik`);

  return bagian.join(" ");
}

// ---------- PWA: Service Worker + Install ----------

function swDidukung() {
  return "serviceWorker" in navigator;
}

async function registrasiServiceWorker() {
  if (!swDidukung()) return;

  if (location.protocol === "file:") {
    console.info("[PWA] Service worker tidak jalan di file://. Jalankan via http(s) / localhost.");
    return;
  }

  try {
    const reg = await navigator.serviceWorker.register("./service-worker.js", {
      scope: "./"
    });
    state.swRegistration = reg;

    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);

    reg.addEventListener("updatefound", () => {
      const baru = reg.installing;
      if (!baru) return;
      baru.addEventListener("statechange", () => {
        if (baru.state === "installed" && navigator.serviceWorker.controller) {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: "SKIP_WAITING" });
          }
        }
      });
    });
  } catch (e) {
    console.warn("[PWA] Registrasi service worker gagal:", e);
  }
}

function sudahTerinstall() {
  // Deteksi: PWA berjalan di mode standalone (jendela sendiri)
  try {
    if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
    if (window.navigator.standalone === true) return true;
  } catch (e) {}
  return false;
}

function inisialisasiInstall() {
  const btn = document.getElementById("install-btn");
  if (!btn) return;

  // Kalau sudah install, sembunyikan tombol
  if (sudahTerinstall()) {
    btn.hidden = true;
    return;
  }

  // Kalau browser tidak dukung install prompt, tetap tampilkan tombol
  // dengan mode panduan manual
  const dukungPrompt = "onbeforeinstallprompt" in window;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    state.installPrompt = e;
    btn.hidden = false;
    btn.dataset.mode = "prompt";
    btn.title = "Install aplikasi";
    btn.setAttribute("aria-label", "Install aplikasi");
  });

  // Fallback: kalau 2 detik tidak ada event, tetap tampilkan tombol
  // dengan mode panduan manual
  setTimeout(() => {
    if (btn.hidden && !state.installPrompt && !sudahTerinstall()) {
      btn.hidden = false;
      btn.dataset.mode = "manual";
      btn.title = "Cara install ke perangkat";
      btn.setAttribute("aria-label", "Cara install ke perangkat");
    }
  }, 2000);

  btn.addEventListener("click", async () => {
    // Mode prompt: pakai native install
    if (state.installPrompt) {
      state.installPrompt.prompt();
      try {
        const hasil = await state.installPrompt.userChoice;
        if (hasil && hasil.outcome === "accepted") {
          btn.hidden = true;
        }
      } catch (e) {}
      state.installPrompt = null;
      return;
    }

    // Mode manual: kasih panduan sesuai browser
    const ua = navigator.userAgent;
    const isEdge = /Edg\//.test(ua);
    const isChrome = /Chrome\//.test(ua) && !isEdge;
    const isSafari = /Safari\//.test(ua) && !/Chrome\//.test(ua);
    const isAndroid = /Android/.test(ua);
    const isIOS = /iPhone|iPad|iPod/.test(ua);

    let pesan = "";

    if (isAndroid && isChrome) {
      pesan = "Buka menu ⋮ Chrome → pilih \"Install app\" atau \"Add to Home screen\".";
    } else if (isIOS) {
      pesan = "Buka tombol Share (kotak + panah) di Safari → pilih \"Add to Home Screen\".";
    } else if (isEdge) {
      pesan = "Buka menu ⋯ Edge (kanan atas) → Apps → \"Install this site as an app\".";
    } else if (isChrome) {
      pesan = "Buka menu ⋮ Chrome (kanan atas) → \"Install page as app\" atau klik ikon ⊕ di address bar.";
    } else if (isSafari) {
      pesan = "Buka menu File → \"Add to Dock\" atau tombol Share → \"Add to Home Screen\".";
    } else {
      pesan = "Buka menu browser → cari opsi \"Install app\" atau \"Add to Home Screen\".";
    }

    alert("Cara install ke perangkat:\n\n" + pesan);
  });

  window.addEventListener("appinstalled", () => {
    state.installPrompt = null;
    btn.hidden = true;
  });
}

function perbaruiStatusOffline() {
  const el = document.getElementById("info-offline");
  if (!el) return;
  el.hidden = navigator.onLine;
}

function inisialisasiOfflineIndicator() {
  perbaruiStatusOffline();
  window.addEventListener("online", perbaruiStatusOffline);
  window.addEventListener("offline", perbaruiStatusOffline);
}

// ---------- Tema ----------

function terapkanTema(tema) {
  document.documentElement.dataset.tema = tema;
  try {
    localStorage.setItem("tema", tema);
  } catch (e) {}
}

function inisialisasiTema() {
  const tombol = document.getElementById("theme-toggle");
  if (!tombol) return;
  tombol.addEventListener("click", () => {
    const sekarang = document.documentElement.dataset.tema;
    terapkanTema(sekarang === "gelap" ? "terang" : "gelap");
  });
}

// ---------- Filter jadwal ----------

function terapkanFilter(filter) {
  state.filterJadwal = filter;
  document.documentElement.dataset.filter = filter;
  try {
    localStorage.setItem("filterJadwal", filter);
  } catch (e) {}
  perbaruiFilterUI();
  renderJadwal();
  perbaruiHighlight();
  perbaruiStatusBaris();
}

function perbaruiFilterUI() {
  document.querySelectorAll(".filter-btn").forEach(btn => {
    const aktif = btn.dataset.filter === state.filterJadwal;
    btn.classList.toggle("aktif", aktif);
    btn.setAttribute("aria-pressed", aktif ? "true" : "false");
  });
}

function inisialisasiFilter() {
  const saved = document.documentElement.dataset.filter;
  state.filterJadwal = saved === "hari-ini" ? "hari-ini" : "semua";

  document.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      terapkanFilter(btn.dataset.filter);
    });
  });

  perbaruiFilterUI();
}

// ---------- Notifikasi ----------

function notifDidukung() {
  return typeof window !== "undefined" && "Notification" in window;
}

function perbaruiNotifUI() {
  const btn = document.getElementById("notif-toggle");
  if (!btn) return;

  if (!notifDidukung()) {
    btn.hidden = true;
    return;
  }

  const izin = Notification.permission;
  const aktif = state.notifAktif && izin === "granted";

  btn.classList.toggle("notif-aktif", aktif);
  btn.setAttribute("aria-pressed", aktif ? "true" : "false");
  btn.setAttribute(
    "aria-label",
    aktif ? "Matikan notifikasi kuliah" : "Aktifkan notifikasi kuliah"
  );
  btn.title = aktif ? "Notifikasi aktif · klik untuk matikan" : "Klik untuk aktifkan notifikasi kuliah";
}

function simpanNotifAktif(aktif) {
  state.notifAktif = aktif;
  try {
    localStorage.setItem("notifAktif", aktif ? "1" : "0");
  } catch (e) {}
  perbaruiNotifUI();
}

async function toggleNotif() {
  if (!notifDidukung()) return;

  if (state.notifAktif && Notification.permission === "granted") {
    simpanNotifAktif(false);
    return;
  }

  if (Notification.permission === "default") {
    try {
      const hasil = await Notification.requestPermission();
      if (hasil !== "granted") {
        simpanNotifAktif(false);
        return;
      }
    } catch (e) {
      simpanNotifAktif(false);
      return;
    }
  }

  if (Notification.permission === "granted") {
    simpanNotifAktif(true);
    cekNotifikasi();
  } else {
    simpanNotifAktif(false);
  }
}

function inisialisasiNotif() {
  const btn = document.getElementById("notif-toggle");
  if (!btn) return;

  if (!notifDidukung()) {
    btn.hidden = true;
    return;
  }

  let aktif = false;
  try {
    aktif = localStorage.getItem("notifAktif") === "1";
  } catch (e) {}

  if (aktif && Notification.permission !== "granted") {
    aktif = false;
  }

  state.notifAktif = aktif;
  perbaruiNotifUI();

  btn.addEventListener("click", toggleNotif);
}

function cekNotifikasi() {
  if (!state.notifAktif || !notifDidukung()) return;
  if (Notification.permission !== "granted") return;

  const d = new Date();
  const tanggalKunci = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const menitSekarangVal = menitSekarang();
  const hariSekarang = hariIni();

  for (const mk of mataKuliah) {
    if (mk.hari !== hariSekarang) continue;

    const [jamMulai] = mk.jam.split("-");
    const mulai = jamKeMenit(jamMulai);
    const selisih = mulai - menitSekarangVal;

    if (selisih > 0 && selisih <= MENIT_REMINDER) {
      const kunci = `${tanggalKunci}|${mk.kode}|${jamMulai}`;
      if (state.notifTerkirim.has(kunci)) continue;
      state.notifTerkirim.add(kunci);

      const tempat = mk.online ? "Online" : `Ruang ${mk.ruang}`;
      const title = "Kuliah 10 menit lagi";
      const body = `${mk.nama}\n${mk.jam} · ${tempat}\nKode dosen: ${mk.dosen}`;

      kirimNotifikasi({ title, body, tag: kunci });
    }
  }
}

function kirimNotifikasi({ title, body, tag }) {
  // Prioritas 1: via service worker (jalan walau halaman tidak fokus)
  if (state.swRegistration && state.swRegistration.active) {
    try {
      state.swRegistration.active.postMessage({
        type: "TAMPILKAN_NOTIFIKASI",
        payload: {
          title,
          body,
          tag,
          icon: "./icon-192.png",
          badge: "./icon-192.png"
        }
      });
      return;
    } catch (e) {
      console.warn("[Notif] Gagal kirim via SW, coba fallback:", e);
    }
  }

  // Prioritas 2: Notification API langsung
  try {
    const n = new Notification(title, {
      body,
      tag,
      icon: "./icon-192.png"
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch (e) {
    console.warn("[Notif] Gagal tampilkan notifikasi:", e);
  }
}

// ---------- Jam realtime ----------

function renderJam() {
  const d = new Date();
  const el = document.getElementById("jam-sekarang");
  if (!el) return;
  el.textContent =
    `${namaHari[d.getDay()]}, ${d.getDate()} ${namaBulan[d.getMonth()]} · ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// ---------- Header ----------

function renderHeader() {
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val ?? "";
  };
  set("info-nama", mahasiswa.nama);
  set("info-nim", mahasiswa.nim);
  set("info-kelas", mahasiswa.kelas);
  set("info-prodi", mahasiswa.prodi);
  set("info-semester", semester.label);
}

// ---------- Hitungan mundur ----------

function targetWaktuKuliah(hasil) {
  if (!hasil) return null;

  const { mk, status } = hasil;
  const [jamMulai, jamSelesai] = mk.jam.split("-");
  const selisihHari = selisihHariKe(mk.hari);

  const sekarang = new Date();
  const target = new Date(sekarang);
  target.setSeconds(0, 0);
  target.setDate(sekarang.getDate() + selisihHari);

  if (status === "berlangsung") {
    const [h, m] = jamSelesai.split(":").map(Number);
    target.setHours(h, m, 0, 0);
    return target;
  }

  const [h, m] = jamMulai.split(":").map(Number);
  target.setHours(h, m, 0, 0);
  return target;
}

function perbaruiHitungMundur() {
  const el = document.getElementById("hitung-mundur");
  if (!el) return;

  const hasil = state.hasilSekarang;
  const target = targetWaktuKuliah(hasil);
  if (!target) {
    el.textContent = "";
    return;
  }

  const sisa = target - new Date();

  if (hasil.status === "berlangsung") {
    el.textContent = `Berakhir dalam ${formatDurasi(sisa)}`;
  } else {
    el.textContent = `Mulai dalam ${formatDurasi(sisa)}`;
  }
}

// ---------- Kuliah berikutnya ----------

function cariKuliahSekarang() {
  if (mataKuliah.length === 0) return null;

  const menit = menitSekarang();
  const mulai = urutanHari.indexOf(hariIni());
  if (mulai === -1) return null;

  for (let i = mulai; i < urutanHari.length; i++) {
    const hari = urutanHari[i];
    const daftarHariIni = mataKuliah
      .filter(mk => mk.hari === hari)
      .sort((a, b) => jamKeMenit(a.jam.split("-")[0]) - jamKeMenit(b.jam.split("-")[0]));

    if (daftarHariIni.length === 0) continue;

    for (const mk of daftarHariIni) {
      const [jamMulai, jamSelesai] = mk.jam.split("-");
      const m1 = jamKeMenit(jamMulai);
      const m2 = jamKeMenit(jamSelesai);

      if (i === mulai) {
        if (menit >= m1 && menit < m2) {
          return { mk, status: "berlangsung" };
        }
        if (menit < m1) {
          return { mk, status: "akan-datang" };
        }
      } else {
        return { mk, status: "akan-datang" };
      }
    }
  }

  const pertamaMingguDepan = [...mataKuliah].sort((a, b) => {
    const selisihHari = urutanHari.indexOf(a.hari) - urutanHari.indexOf(b.hari);
    if (selisihHari !== 0) return selisihHari;
    return jamKeMenit(a.jam.split("-")[0]) - jamKeMenit(b.jam.split("-")[0]);
  })[0];

  return { mk: pertamaMingguDepan, status: "minggu-depan" };
}

function labelKartu(status, hariMk) {
  if (status === "berlangsung") return "Sedang berlangsung";
  if (status === "minggu-depan") return "Minggu depan";

  const selisih = selisihHariKe(hariMk);
  if (selisih === 0) return "Hari ini";
  if (selisih === 1) return "Besok";
  return hariMk;
}

function kunciKartu(hasil) {
  if (!hasil) return "kosong";
  return `${hasil.mk.kode}|${hasil.status}|${labelKartu(hasil.status, hasil.mk.hari)}`;
}

function renderKuliahBerikutnya() {
  const container = document.getElementById("kuliah-berikutnya");
  if (!container) return;

  const hasil = cariKuliahSekarang();
  const kunci = kunciKartu(hasil);

  state.hasilSekarang = hasil;

  if (kunci !== state.kunciKartu) {
    state.kunciKartu = kunci;

    if (!hasil) {
      container.innerHTML = `
        <div class="next-card next-kosong">
          <div>Belum ada data mata kuliah.</div>
          <button type="button" class="btn" id="btn-tambah-dari-kosong" style="margin-top:12px;">Tambah mata kuliah</button>
        </div>
      `;
      document.getElementById("btn-tambah-dari-kosong")?.addEventListener("click", () => bukaForm());
    } else {
      const { mk, status } = hasil;
      const label = labelKartu(status, mk.hari);
      const kelas = status === "berlangsung" ? "next-berlangsung" : "";
      const [jamMulai, jamSelesai] = mk.jam.split("-");
      const href = escapeHref(mk.materi);

      container.innerHTML = `
        <div class="next-card ${kelas}">
          <div class="next-label">${escapeHtml(label)}</div>
          <div class="next-nama">${escapeHtml(mk.nama)}</div>
          <div class="next-detail">
            <span>${escapeHtml(mk.hari)}</span>
            <span class="meta-sep">·</span>
            <span>${escapeHtml(jamMulai)} – ${escapeHtml(jamSelesai)}</span>
            <span class="meta-sep">·</span>
            <span>${escapeHtml(mk.online ? "Online" : "Ruang " + mk.ruang)}</span>
            <span class="meta-sep">·</span>
            <span>${escapeHtml(mk.sks)} SKS</span>
            <span class="meta-sep">·</span>
            <span>Kode dosen: ${escapeHtml(mk.dosen)}</span>
          </div>
          <div class="next-action">
            ${href
              ? `<a class="btn" href="${href}" target="_blank" rel="noopener">Buka materi</a>`
              : `<span class="btn disabled">Belum ada</span>`}
          </div>
          <div class="next-countdown" id="hitung-mundur"></div>
        </div>
      `;
    }
  }

  perbaruiHitungMundur();
}

// ---------- Jadwal mingguan ----------

function ringkasanHari(daftar) {
  const jumlahMk = daftar.length;
  const jumlahSks = daftar.reduce((total, mk) => total + (mk.sks || 0), 0);
  return `${jumlahMk} MK · ${jumlahSks} SKS`;
}

function renderStats() {
  const totalMk = document.getElementById("stat-total-mk");
  const totalSks = document.getElementById("stat-total-sks");
  const hariIniMk = document.getElementById("stat-hari-ini");
  const hariIniSks = document.getElementById("stat-sks-hari-ini");

  const daftar = mataKuliah;
  const hari = hariIni();
  const hariIniDaftar = daftar.filter(mk => mk.hari === hari);

  if (totalMk) totalMk.textContent = daftar.length;
  if (totalSks) totalSks.textContent = hitungTotalSKS(daftar);
  if (hariIniMk) hariIniMk.textContent = hariIniDaftar.length;
  if (hariIniSks) hariIniSks.textContent = hitungTotalSKS(hariIniDaftar);
}

function renderJadwal() {
  const container = document.getElementById("daftar-hari");
  const kosong = document.getElementById("jadwal-kosong");
  if (!container) return;
  container.innerHTML = "";

  const hariSekarang = hariIni();
  const filterAktif = state.filterJadwal === "hari-ini";
  const daftarTersaring = cariMataKuliah(state.cariTeks);

  let jumlahDitampilkan = 0;

  urutanHari.forEach(hari => {
    if (filterAktif && hari !== hariSekarang) return;

    const daftar = daftarTersaring
      .filter(mk => mk.hari === hari)
      .sort((a, b) => jamKeMenit(a.jam.split("-")[0]) - jamKeMenit(b.jam.split("-")[0]))
      .map((mk, i) => ({ mk, realIndex: mataKuliah.indexOf(mk) }));

    if (daftar.length === 0) return;

    jumlahDitampilkan += daftar.length;

    const div = document.createElement("div");
    div.className = "hari";
    div.dataset.hari = hari;

    const h3 = document.createElement("h3");
    h3.textContent = hari;
    div.appendChild(h3);

    const ringkas = document.createElement("span");
    ringkas.className = "hari-ringkas";
    ringkas.textContent = ringkasanHari(daftar.map(d => d.mk));
    h3.appendChild(ringkas);

    daftar.forEach(({ mk, realIndex }) => {
      const [jamMulai, jamSelesai] = mk.jam.split("-");

      const item = document.createElement("div");
      item.className = "mk";
      item.dataset.kode = mk.kode;
      item.dataset.jam = mk.jam;
      item.dataset.hari = hari;
      item.dataset.index = realIndex;
      item.addEventListener("click", (e) => {
        if (e.target.closest("a, button")) return;
        bukaDetail(realIndex);
      });

      const detail = [];
      detail.push(`<span>${escapeHtml(mk.online ? "Online" : mk.ruang)}</span>`);
      if (mk.online) {
        detail.push(`<span class="badge-online">MK Online</span>`);
      }
      detail.push(`<span class="meta-sep">·</span>`);
      detail.push(`<span>Kode dosen: ${escapeHtml(mk.dosen)}</span>`);
      detail.push(`<span class="meta-sep">·</span>`);
      detail.push(`<span>${escapeHtml(mk.sks)} SKS</span>`);

      const href = escapeHref(mk.materi);

      item.innerHTML = `
        <div class="mk-jam">
          ${escapeHtml(jamMulai)}
          <span class="mk-jam-selesai">– ${escapeHtml(jamSelesai)}</span>
        </div>
        <div class="mk-info">
          <div class="nama">${escapeHtml(mk.nama)}</div>
          <div class="detail">${detail.join(" ")}</div>
        </div>
        <div class="mk-action">
          ${href
            ? `<a class="btn" href="${href}" target="_blank" rel="noopener">Buka materi</a>`
            : `<span class="btn disabled">Belum ada</span>`}
        </div>
      `;
      div.appendChild(item);
    });

    container.appendChild(div);
  });

  if (kosong) {
    kosong.hidden = !(filterAktif && jumlahDitampilkan === 0);
  }

  renderStats();
  perbaruiHighlight();
}

// ---------- Modal detail mata kuliah ----------

function bukaDetail(index) {
  const mk = mataKuliah[index];
  if (!mk) return;
  state.mkDetail = { index, mk };

  const tempat = mk.online ? "Online" : `Ruang ${mk.ruang}`;
  const materiEl = document.getElementById("modal-materi");
  const href = escapeHref(mk.materi);

  document.getElementById("modal-nama").textContent = escapeHtml(mk.nama);
  document.getElementById("modal-kode").textContent = `Kode: ${escapeHtml(mk.kode)}`;
  document.getElementById("modal-sks").textContent = `${mk.sks} SKS`;
  document.getElementById("modal-tipe").textContent = mk.online ? "Online" : "Daring";
  document.getElementById("modal-hari").textContent = escapeHtml(mk.hari);
  document.getElementById("modal-jam").textContent = escapeHtml(mk.jam);
  document.getElementById("modal-tempat").textContent = escapeHtml(tempat);
  document.getElementById("modal-dosen").textContent = escapeHtml(mk.dosen || "—");

  if (materiEl) {
    if (href) {
      materiEl.innerHTML = `<a class="btn" href="${href}" target="_blank" rel="noopener" style="font-size:0.78rem;padding:5px 10px;">Buka materi</a>`;
    } else {
      materiEl.innerHTML = `<span class="btn disabled" style="font-size:0.78rem;padding:5px 10px;">Belum ada</span>`;
    }
  }

  const modal = document.getElementById("modal-detail");
  const overlay = document.getElementById("modal-overlay");
  if (modal) modal.showModal();
  if (overlay) overlay.addEventListener("click", tutupDetail);
}

function tutupDetail() {
  const modal = document.getElementById("modal-detail");
  if (modal) modal.close();
  state.mkDetail = null;
}

function hapusDetailMK() {
  if (!state.mkDetail) return;
  if (!confirm(`Hapus mata kuliah "${state.mkDetail.mk.nama}"?`)) return;

  const index = state.mkDetail.index;
  const mk = state.mkDetail.mk;

  tutupDetail();
  hapusMataKuliah(index);
  renderJadwal();
  renderKuliahBerikutnya();

  tampilkanToastUndo(index, mk);
}

function tampilkanToastUndo(index, mk) {
  const toast = document.getElementById("toast");
  const isi = document.getElementById("toast-isi");
  const btnAksi = document.getElementById("toast-aksi");
  const btnTutup = document.getElementById("toast-tutup");

  if (!toast || !isi || !btnAksi || !btnTutup) return;

  if (state.undo.timer) clearTimeout(state.undo.timer);

  isi.textContent = `"${mk.nama}" dihapus.`;
  btnAksi.textContent = "Batalkan";
  state.undo.mk = mk;
  state.undo.index = index;

  toast.hidden = false;

  btnAksi.onclick = () => {
    batalkanHapus();
    toast.hidden = true;
  };

  btnTutup.onclick = () => {
    toast.hidden = true;
  };

  state.undo.timer = setTimeout(() => {
    state.undo = { mk: null, index: null, timer: null };
    toast.hidden = true;
  }, 5000);
}

function batalkanHapus() {
  if (state.undo.index == null || !state.undo.mk) return;
  const { mk, index } = state.undo;
  mataKuliah.splice(index, 0, mk);
  simpanMataKuliah(mataKuliah);
  renderJadwal();
  renderKuliahBerikutnya();
  state.undo = { mk: null, index: null, timer: null };
}

// ---------- Modal form tambah/edit ----------

function bukaForm(index) {
  state.indexEdit = index === undefined ? null : index;
  const judul = document.getElementById("modal-form-judul");
  const form = document.getElementById("form-mk");
  const inputIndex = document.getElementById("input-index-edit");

  if (judul) judul.textContent = index === undefined ? "Tambah mata kuliah" : "Edit mata kuliah";
  if (form) form.reset();
  if (inputIndex) inputIndex.value = index === undefined ? "" : index;

  const mk = index !== null ? mataKuliah[index] : null;
  if (mk) {
    document.getElementById("input-nama").value = mk.nama;
    document.getElementById("input-kode").value = mk.kode;
    document.getElementById("input-sks").value = mk.sks;
    document.getElementById("input-hari").value = mk.hari;
    document.getElementById("input-jam").value = mk.jam;
    document.getElementById("input-ruang").value = mk.ruang;
    document.getElementById("input-dosen").value = mk.dosen;
    document.getElementById("input-materi").value = mk.materi;
    document.getElementById("input-online").checked = mk.online === true;
  } else {
    document.getElementById("input-nama").value = "";
    document.getElementById("input-kode").value = "";
    document.getElementById("input-sks").value = "3";
    document.getElementById("input-hari").value = "Senin";
    document.getElementById("input-jam").value = "";
    document.getElementById("input-ruang").value = "";
    document.getElementById("input-dosen").value = "";
    document.getElementById("input-materi").value = "";
    document.getElementById("input-online").checked = false;
  }

  const modal = document.getElementById("modal-form");
  const overlay = document.getElementById("modal-form-overlay");
  if (modal) modal.showModal();
  if (overlay) overlay.addEventListener("click", tutupForm);
}

function tutupForm() {
  const modal = document.getElementById("modal-form");
  if (modal) modal.close();
  state.indexEdit = null;
  document.querySelectorAll(".pesan-field").forEach(el => { el.hidden = true; });
  document.querySelectorAll(".input-error").forEach(el => el.classList.remove("input-error"));
}

function simpanFormHandler(e) {
  e.preventDefault();
  const btnSimpan = document.getElementById("btn-simpan-mk");
  document.querySelectorAll(".pesan-field").forEach(el => { el.hidden = true; });
  document.querySelectorAll(".input-error").forEach(el => el.classList.remove("input-error"));

  const inputNama = document.getElementById("input-nama");
  const inputJam = document.getElementById("input-jam");

  const nama = inputNama.value.trim();
  const kode = document.getElementById("input-kode").value.trim();
  const sks = Number(document.getElementById("input-sks").value);
  const hari = document.getElementById("input-hari").value;
  const jam = inputJam.value.trim();
  const ruang = document.getElementById("input-ruang").value.trim();
  const dosen = document.getElementById("input-dosen").value.trim();
  const materi = document.getElementById("input-materi").value.trim();
  const online = document.getElementById("input-online").checked;

  let adaError = false;

  if (!nama) {
    inputNama.classList.add("input-error");
    const err = document.getElementById("error-nama");
    err.textContent = "Nama mata kuliah wajib diisi.";
    err.hidden = false;
    inputNama.focus();
    adaError = true;
  }
  if (!adaError && !/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(jam)) {
    inputJam.classList.add("input-error");
    const err = document.getElementById("error-jam");
    err.textContent = "Format jam tidak valid (contoh: 08:20-10:50).";
    err.hidden = false;
    inputJam.focus();
    adaError = true;
  }
  if (adaError) return;

  // Loading state
  if (btnSimpan) {
    btnSimpan.disabled = true;
    btnSimpan.textContent = "Menyimpan...";
    btnSimpan.setAttribute("aria-busy", "true");
  }

  const mkBaru = { kode, nama, hari, jam, sks, ruang, dosen, materi, online };

  if (state.indexEdit === null) {
    tambahMataKuliah(mkBaru);
  } else {
    ubahMataKuliah(state.indexEdit, mkBaru);
  }

  tutupForm();
  renderJadwal();
  renderKuliahBerikutnya();

  if (btnSimpan) {
    btnSimpan.disabled = false;
    btnSimpan.textContent = "Simpan";
    btnSimpan.removeAttribute("aria-busy");
  }
}

// ---------- Pencarian ----------

function inisialisasiPencarian() {
  const input = document.getElementById("input-cari");
  const btnHapus = document.getElementById("btn-hapus-cari");
  if (!input) return;

  let timeout;
  input.addEventListener("input", () => {
    state.cariTeks = input.value;
    btnHapus.hidden = !state.cariTeks;
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      renderJadwal();
    }, 150);
  });

  btnHapus.addEventListener("click", () => {
    input.value = "";
    state.cariTeks = "";
    btnHapus.hidden = true;
    renderJadwal();
    input.focus();
  });
}

// ---------- Pembaruan realtime ----------

function perbaruiStatusBaris() {
  const hariSekarang = hariIni();
  const menit = menitSekarang();

  document.querySelectorAll(".mk").forEach(baris => {
    const hariBaris = baris.dataset.hari;
    const hariIniBaris = hariBaris === hariSekarang;

    const [jamMulai, jamSelesai] = baris.dataset.jam.split("-");
    const m1 = jamKeMenit(jamMulai);
    const m2 = jamKeMenit(jamSelesai);

    const sedangBerlangsung = hariIniBaris && menit >= m1 && menit < m2;
    const sudahLewat = hariIniBaris && menit >= m2;

    let teksSisa = "";
    if (sedangBerlangsung) {
      const sisaMs = m2 * 60000 - (menit * 60000 + new Date().getSeconds() * 1000);
      teksSisa = ` · ${formatDurasiSingkat(sisaMs)} lagi`;
    }

    const statusBaru = `${sedangBerlangsung}|${sudahLewat}|${teksSisa}`;

    if (baris.dataset.status === statusBaru) return;
    baris.dataset.status = statusBaru;

    baris.classList.toggle("mk-berlangsung", sedangBerlangsung);
    baris.classList.toggle("mk-lewat", sudahLewat);

    const namaEl = baris.querySelector(".nama");
    if (namaEl) {
      const lama = namaEl.querySelector(".mk-sisa");
      if (lama) lama.remove();

      if (sedangBerlangsung) {
        const span = document.createElement("span");
        span.className = "mk-sisa";
        span.textContent = `· ${formatDurasiSingkat(m2 * 60000 - (menit * 60000 + new Date().getSeconds() * 1000))} lagi`;
        namaEl.appendChild(span);
      }
    }
  });
}

function perbaruiHighlight() {
  const sekarang = hariIni();
  document.querySelectorAll(".hari").forEach(el => {
    el.classList.toggle("hari-ini", el.dataset.hari === sekarang);
  });
}

function perbarui() {
  renderKuliahBerikutnya();
  renderStats();
  perbaruiHighlight();
  perbaruiStatusBaris();
}

// ---------- Penjadwalan tepat waktu ----------

function milidetikKePerubahanBerikutnya() {
  const d = new Date();
  const detikSekarang = d.getSeconds() + d.getMilliseconds() / 1000;
  const sisaDetikKeMenitBerikutnya = 60 - detikSekarang;

  const menit = menitSekarang();

  const titik = [];
  for (const mk of mataKuliah) {
    const [jm, js] = mk.jam.split("-");
    titik.push(jamKeMenit(jm));
    titik.push(jamKeMenit(js));
  }

  let selisihMenit = null;
  for (const t of titik) {
    if (t > menit) {
      const delta = t - menit;
      if (selisihMenit === null || delta < selisihMenit) selisihMenit = delta;
    }
  }

  const menitKeTengahMalam = 24 * 60 - menit;
  if (selisihMenit === null || selisihMenit > menitKeTengahMalam) {
    selisihMenit = menitKeTengahMalam;
  }

  const totalDetik = sisaDetikKeMenitBerikutnya + (selisihMenit - 1) * 60;
  return totalDetik * 1000 + 200;
}

function jadwalkanPerubahanBerikutnya() {
  if (state.timerPerubahan) clearTimeout(state.timerPerubahan);
  const delay = milidetikKePerubahanBerikutnya();
  state.timerPerubahan = setTimeout(() => {
    perbarui();
    jadwalkanPerubahanBerikutnya();
  }, delay);
}

// ---------- Loop realtime ----------

function tickRealtime() {
  // Setiap fungsi dibungkus try/catch agar satu error tidak mematikan
  // seluruh loop realtime.
  try { renderJam(); } catch (e) { console.warn("[Tick] renderJam:", e); }
  try { perbaruiHitungMundur(); } catch (e) { console.warn("[Tick] perbaruiHitungMundur:", e); }
  try { perbaruiStatusBaris(); } catch (e) { console.warn("[Tick] perbaruiStatusBaris:", e); }
  try { cekNotifikasi(); } catch (e) { console.warn("[Tick] cekNotifikasi:", e); }
}

function mulaiLoopRealtime() {
  if (state.timerRealtime) clearInterval(state.timerRealtime);
  tickRealtime();
  state.timerRealtime = setInterval(tickRealtime, 1000);
}

function hentikanLoopRealtime() {
  if (state.timerRealtime) {
    clearInterval(state.timerRealtime);
    state.timerRealtime = null;
  }
  if (state.timerPerubahan) {
    clearTimeout(state.timerPerubahan);
    state.timerPerubahan = null;
  }
}

// ---------- Inisialisasi ----------

document.addEventListener("DOMContentLoaded", () => {
  inisialisasiTema();
  inisialisasiFilter();
  inisialisasiNotif();
  inisialisasiInstall();
  inisialisasiOfflineIndicator();
  inisialisasiPencarian();
  registrasiServiceWorker();
  renderHeader();
  renderJadwal();
  perbarui();
  mulaiLoopRealtime();
  jadwalkanPerubahanBerikutnya();

  // Tombol tambah mata kuliah
  const btnTambah = document.getElementById("btn-tambah-mk");
  if (btnTambah) {
    btnTambah.addEventListener("click", () => bukaForm());
  }

  // Detail modal: tutup & hapus
  const btnTutupDetail = document.getElementById("btn-tutup-modal");
  const btnTutupDetail2 = document.getElementById("btn-tutup-modal-2");
  const btnHapusDetail = document.getElementById("btn-hapus-mk");
  if (btnTutupDetail) btnTutupDetail.addEventListener("click", tutupDetail);
  if (btnTutupDetail2) btnTutupDetail2.addEventListener("click", tutupDetail);
  if (btnHapusDetail) btnHapusDetail.addEventListener("click", hapusDetailMK);

  // Edit dari detail modal -> buka form
  const btnEditDetail = document.getElementById("btn-edit-mk");
  if (btnEditDetail) {
    btnEditDetail.addEventListener("click", () => {
      if (state.mkDetail != null) {
        const indexEdit = state.mkDetail.index;
        tutupDetail();
        bukaForm(indexEdit);
      }
    });
  }

  // Form modal: tutup, batal, simpan
  const btnTutupForm = document.getElementById("btn-tutup-form");
  const btnBatalForm = document.getElementById("btn-batal-form");
  const formMk = document.getElementById("form-mk");
  if (btnTutupForm) btnTutupForm.addEventListener("click", tutupForm);
  if (btnBatalForm) btnBatalForm.addEventListener("click", tutupForm);
  if (formMk) formMk.addEventListener("submit", simpanFormHandler);

  // Escape key untuk tutup modal
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const detailModal = document.getElementById("modal-detail");
      const formModal = document.getElementById("modal-form");
      if (detailModal && detailModal.open) {
        tutupDetail();
      }
      if (formModal && formModal.open) {
        tutupForm();
      }
    }
  });

  // Tombol tambah dari empty state
  const btnKosong2 = document.getElementById("btn-tambah-dari-kosong-2");
  if (btnKosong2) {
    btnKosong2.addEventListener("click", () => bukaForm());
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hentikanLoopRealtime();
  } else {
    perbarui();
    mulaiLoopRealtime();
    jadwalkanPerubahanBerikutnya();
  }
});

window.addEventListener("pagehide", hentikanLoopRealtime);