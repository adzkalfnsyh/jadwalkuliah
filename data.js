// ---------- Data mahasiswa ----------
const mahasiswa = {
  nama: "Muhammad Adzka Alfiansyah",
  nim: "19251720",
  kelas: "19.3A.27",
  prodi: "Sistem Informasi"
};

// ---------- Info semester ----------
const semester = {
  label: "Semester Ganjil 2026/2027"
};

// ---------- Kunci penyimpanan ----------
const KUNCI_MATA_KULIAH = "jadwal:mataKuliah:v1";

// ---------- Data mata kuliah default ----------
const MATA_KULIAH_DEFAULT = [
  {
    kode: "0624",
    nama: "Statistika dan Probabilitas",
    hari: "Senin",
    jam: "08:20-10:50",
    sks: 3,
    ruang: "302-N1",
    dosen: "DEA",
    materi: "https://drive.google.com/drive/folders/1wg-0sub1sMmGKVoP00MRQYzISd5qoLDz"
  },
  {
    kode: "154",
    nama: "Character Building",
    hari: "Senin",
    jam: "12:30-15:00",
    sks: 3,
    ruang: "EN2-N1",
    online: true,
    dosen: "YUH",
    materi: "https://drive.google.com/drive/folders/1-Q3fBLERj3tcLfbUDkZTCygOEUxZFBPs"
  },
  {
    kode: "0407",
    nama: "Web Programming II",
    hari: "Selasa",
    jam: "08:20-10:50",
    sks: 3,
    ruang: "A303-N1",
    dosen: "WWK",
    materi: "https://drive.google.com/drive/folders/11CGWwDRx6J3XVuajiEQ4qrmKGs8xWWSf"
  },
  {
    kode: "0367",
    nama: "Metodologi Penelitian",
    hari: "Selasa",
    jam: "12:30-15:00",
    sks: 3,
    ruang: "303-N1",
    dosen: "DDW",
    materi: "https://drive.google.com/drive/folders/19TnilP3anyTfUKi_FA0mH41_JLosoniI"
  },
  {
    kode: "0405",
    nama: "Keamanan Basis Data",
    hari: "Rabu",
    jam: "07:30-10:00",
    sks: 3,
    ruang: "303-N1",
    dosen: "MSF",
    materi: "https://drive.google.com/drive/folders/1tMhn-KBS690PRnRI-drm7HaAwbMJ0I2b"
  },
  {
    kode: "240",
    nama: "Sistem Informasi Manajemen",
    hari: "Rabu",
    jam: "10:00-12:30",
    sks: 3,
    ruang: "303-N1",
    dosen: "NJA",
    materi: "https://drive.google.com/drive/folders/1JNqw87tc8mok8or_MDT_4Z09W48FMktA"
  },
  {
    kode: "0406",
    nama: "Fundamental Data Analyst",
    hari: "Kamis",
    jam: "10:00-12:30",
    sks: 3,
    ruang: "303-N1",
    dosen: "BBB",
    materi: "https://drive.google.com/drive/folders/19WTSb44J_fA4LVOxvravI5ev1WEBwuOc"
  },
  {
    kode: "253",
    nama: "Bahasa Indonesia",
    hari: "Jumat",
    jam: "15:00-16:40",
    sks: 2,
    ruang: "EL2-N1",
    online: true,
    dosen: "DED",
    materi: "https://drive.google.com/drive/folders/1AyoWK-AF9APXeb3p0FXuaouMofDCRnwK"
  }
];

// ---------- Pengelola data mata kuliah (default + localStorage) ----------

function muatMataKuliah() {
  try {
    const simpan = localStorage.getItem(KUNCI_MATA_KULIAH);
    if (simpan) {
      const data = JSON.parse(simpan);
      if (Array.isArray(data) && data.length > 0) {
        return data.map(normalisasiMataKuliah);
      }
    }
  } catch (e) {
    console.warn("[data] Gagal baca localStorage:", e);
  }
  return MATA_KULIAH_DEFAULT.map(normalisasiMataKuliah);
}

function simpanMataKuliah(daftar) {
  try {
    localStorage.setItem(KUNCI_MATA_KULIAH, JSON.stringify(daftar));
  } catch (e) {
    console.warn("[data] Gagal tulis localStorage:", e);
  }
}

function normalisasiMataKuliah(mk) {
  return {
    kode: String(mk.kode || ""),
    nama: String(mk.nama || ""),
    hari: String(mk.hari || "Senin"),
    jam: String(mk.jam || "08:00-09:00"),
    sks: Number(mk.sks) || 0,
    ruang: String(mk.ruang || ""),
    dosen: String(mk.dosen || ""),
    materi: String(mk.materi || ""),
    online: mk.online === true
  };
}

let mataKuliah = muatMataKuliah();

function tambahMataKuliah(mkBaru) {
  const mk = normalisasiMataKuliah(mkBaru);
  mataKuliah.push(mk);
  simpanMataKuliah(mataKuliah);
  return mk;
}

function ubahMataKuliah(index, mkBaru) {
  if (index < 0 || index >= mataKuliah.length) return null;
  mataKuliah[index] = normalisasiMataKuliah(mkBaru);
  simpanMataKuliah(mataKuliah);
  return mataKuliah[index];
}

function hapusMataKuliah(index) {
  if (index < 0 || index >= mataKuliah.length) return null;
  const dihapus = mataKuliah.splice(index, 1)[0];
  simpanMataKuliah(mataKuliah);
  return dihapus;
}

function cariMataKuliah(teks) {
  const q = String(teks || "").toLowerCase().trim();
  if (!q) return mataKuliah.slice();
  return mataKuliah.filter(
    mk =>
      mk.nama.toLowerCase().includes(q) ||
      mk.kode.toLowerCase().includes(q) ||
      mk.dosen.toLowerCase().includes(q) ||
      mk.hari.toLowerCase().includes(q) ||
      mk.ruang.toLowerCase().includes(q)
  );
}

function hitungTotalSKS(daftar) {
  return daftar.reduce((total, mk) => total + (mk.sks || 0), 0);
}