const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Semua data dari API di-escape sebelum masuk ke HTML (mencegah XSS).
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));


async function api(path, method = "GET", body) {
  let res;

  try {
    res = await fetch(`${CONFIG.API}/${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(
      "Server tidak bisa dihubungi. Pastikan backend sudah berjalan."
    );
  }

  const json = await res.json().catch(() => ({}));

  if (!res.ok) {
    const pesan =
      json.pesan ||
      json.message ||
      json.error ||
      `Terjadi kesalahan (${res.status})`;

    throw new Error(pesan);
  }

  return json.data;
}


const rupiah = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");

// Kolom DATE dari node-postgres dikirim sebagai ISO UTC, jadi diubah ke tanggal lokal.
function tgl(v) {
  if (!v) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const tglID = (v) =>
  v ? new Date(tgl(v) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "-";
const hariIni = () => tgl(new Date().toISOString());
const jam = (v) => String(v || "").slice(0, 5);

// 08xx / +628xx / 628xx -> 628xx
function normalWA(v) {
  let n = String(v || "").replace(/\D/g, "");
  if (n.startsWith("0")) n = "62" + n.slice(1);
  return n;
}
const linkWA = (nomor, pesan) => `https://wa.me/${normalWA(nomor)}?text=${encodeURIComponent(pesan)}`;

const gambarAman = (u) => (/^(https?:\/\/|data:image\/)/i.test(u || "") ? u : "");

const WARNA = {
  terverifikasi: "bg-emerald-100 text-emerald-800",
  menunggu: "bg-amber-100 text-amber-800", menunggu_verifikasi: "bg-sky-100 text-sky-800",
  dikonfirmasi: "bg-emerald-100 text-emerald-800", terverifikasi: "bg-emerald-100 text-emerald-800",
  nonaktif: "bg-slate-100 text-slate-700", aktif: "bg-emerald-100 text-emerald-800",
  berlangsung: "bg-indigo-100 text-indigo-800", selesai: "bg-slate-200 text-slate-700",
  ditolak: "bg-rose-100 text-rose-800", dibatalkan: "bg-rose-100 text-rose-800",
  lunas: "bg-emerald-100 text-emerald-800", belum_bayar: "bg-rose-100 text-rose-800",
};
const badge = (s) =>
  `<span class="inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA[s] || "bg-slate-100 text-slate-700"}">${esc(String(s || "-").replace(/_/g, " "))}</span>`;

function toast(pesan, gagal = false) {
  const el = document.createElement("div");
  el.setAttribute("role", "status");
  el.className = `fixed bottom-5 right-5 z-[70] max-w-sm rounded-xl px-4 py-3 text-sm font-medium text-white shadow-xl animate-naik ${gagal ? "bg-rose-600" : "bg-emerald-600"}`;
  el.textContent = pesan;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}


function modal(isi, lebar = "max-w-2xl") {
  tutupModal();

  const el = document.createElement("div");
  el.id = "modal";
  el.className =
    "fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-2 sm:p-4 backdrop-blur-sm animate-pudar";

  el.innerHTML = `
    <div
      role="dialog"
      aria-modal="true"
      class="relative my-3 sm:my-6 w-full ${lebar} rounded-2xl sm:rounded-3xl bg-white p-4 sm:p-6 shadow-2xl animate-muncul"
    >
      <button
        type="button"
        aria-label="Tutup"
        data-tutup
        class="no-print absolute right-4 top-4 h-9 w-9 rounded-full bg-slate-100 text-lg hover:bg-slate-200"
      >&times;</button>
      ${isi}
    </div>
  `;

  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-tutup]")) {
      tutupModal();
    }
  });

  document.body.appendChild(el);
  document.body.classList.add("overflow-hidden");

  return el;
}

function tutupModal() {
  $("#modal")?.remove();
  document.body.classList.remove("overflow-hidden");
}
document.addEventListener("keydown", (e) => e.key === "Escape" && tutupModal());

// Gambar dikecilkan agar muat dalam batas express.json() (100kb).
function kompresGambar(file, batas = 80000) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error("Gunakan file JPG, PNG, atau WEBP"));
    if (file.size > 5e6) return reject(new Error("Ukuran file maksimal 5 MB"));
    const img = new Image();
    img.onload = () => {
      let sisi = 1000, mutu = 0.75, hasil;
      do {
        const k = Math.min(1, sisi / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        const x = c.getContext("2d");
        x.fillStyle = "#fff";
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
        hasil = c.toDataURL("image/jpeg", mutu);
        sisi *= 0.85;
        mutu = Math.max(0.5, mutu - 0.05);
      } while (hasil.length > batas);
      URL.revokeObjectURL(img.src);
      resolve(hasil);
    };
    img.onerror = () => reject(new Error("Gambar tidak bisa dibaca"));
    img.src = URL.createObjectURL(file);
  });
}

// Penomoran kursi bus: baris 2-2, lalu 5 kursi berderet (A-E) paling belakang.
function nomorKursi(n) {
  const depan = n >= 9 ? n - 5 : n;
  return Array.from({ length: n }, (_, i) =>
    i < depan ? Math.floor(i / 4) + 1 + "ABCD"[i % 4] : Math.ceil(depan / 4) + 1 + "ABCDE"[i - depan]);
}
