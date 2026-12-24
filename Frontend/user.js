let D = { kendaraan: [], rute: [], jadwal_bus: [], kategori_kendaraan: [] };
let filterJenis = "";
const jenisDari = (k) => String(k.jenis || "").toLowerCase();

async function muat() {
  $("#daftar").innerHTML = Array(3).fill('<div class="h-80 animate-pulse rounded-3xl bg-slate-200"></div>').join("");
  try {
    const nama = Object.keys(D);
    const hasil = await Promise.all(nama.map((n) => api(n)));
    nama.forEach((n, i) => (D[n] = hasil[i]));
    tampilArmada();
  } catch (e) {
    $("#daftar").innerHTML = `<p class="col-span-full rounded-2xl bg-rose-50 p-6 text-rose-700">${esc(e.message)}</p>`;
  }
}

const foto = (k, kelas) =>
  gambarAman(k.gambar)
    ? `<img src="${esc(k.gambar)}" alt="${esc(k.nama_kendaraan)}" class="${kelas} w-full object-cover transition duration-500 group-hover:scale-110">`
    : `<div class="${kelas} flex w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-600 text-7xl transition duration-500 group-hover:scale-110">${jenisDari(k) === "bus" ? "🚌" : "🚗"}</div>`;

const hargaBus = (k) => {
  const h = D.jadwal_bus.filter((j) => j.id_kendaraan == k.id_kendaraan && j.status === "aktif").map((j) => Number(j.harga_per_kursi));
  return h.length ? `${rupiah(Math.min(...h))}<small class="font-medium text-slate-500">/kursi</small>` : '<small class="text-slate-500">Belum ada jadwal</small>';
};

function tampilArmada() {
  const list = D.kendaraan.filter(
  (k) =>
    k.status === "aktif" &&
    (!filterJenis || jenisDari(k) === filterJenis)
);
  $("#daftar").innerHTML = list.length
    ? list.map((k, i) => `
      <article class="group animate-naik overflow-hidden rounded-3xl bg-white shadow-sm transition hover:-translate-y-2 hover:shadow-2xl" style="animation-delay:${i * 80}ms">
        <div class="overflow-hidden">${foto(k, "h-44")}</div>
        <div class="p-5">
          <div class="flex items-start justify-between gap-2"><h3 class="text-lg font-bold">${esc(k.nama_kendaraan)}</h3>${badge(k.status)}</div>
          <p class="text-sm text-slate-500">${esc(D.kategori_kendaraan.find((c) => c.id_kategori == k.id_kategori)?.nama_kategori || k.jenis)} · ${esc(k.kapasitas)} kursi</p>
          <p class="mt-3 text-xl font-extrabold">${jenisDari(k) === "bus" ? hargaBus(k) : `${rupiah(k.harga_per_hari)}<small class="font-medium text-slate-500">/hari</small>`}</p>
          <button class="btn btn-gelap mt-4 w-full" data-detail="${esc(k.id_kendaraan)}">Lihat detail</button>
        </div>
      </article>`).join("")
    : '<p class="col-span-full text-slate-500">Belum ada kendaraan. Tambahkan lewat halaman admin.</p>';
}

function detail(id) {
  const k = D.kendaraan.find(
    (x) => x.id_kendaraan == id && x.status === "aktif"
  );
  if (!k) {
    return toast("Kendaraan sedang tidak tersedia.", true);
  }
  modal(`
    <div class="group overflow-hidden rounded-2xl">${foto(k, "h-60")}</div>
    <h3 class="mt-4 text-2xl font-extrabold">${esc(k.nama_kendaraan)}</h3>
    <p class="text-slate-500">${esc(k.jenis)} · kapasitas ${esc(k.kapasitas)}</p>
    <p class="mt-3">${esc(k.deskripsi)}</p>
    <div class="mt-3 flex flex-wrap gap-2">${String(k.fasilitas || "").split(",").filter((f) => f.trim()).map((f) => `<span class="rounded-full bg-amber-50 px-3 py-1 text-sm">✓ ${esc(f.trim())}</span>`).join("")}</div>
    <button class="btn btn-utama mt-6 w-full" data-pesan="${esc(k.id_kendaraan)}" ${k.status === "perawatan" ? "disabled" : ""}>Pesan sekarang</button>`);
}

/* ---------- FORM PEMESANAN ---------- */
let F; // keadaan form aktif

function formPesan(id) {
  const k = D.kendaraan.find(
    (x) => x.id_kendaraan == id && x.status === "aktif"
  );

  if (!k) {
    return toast("Kendaraan sedang tidak tersedia untuk dipesan.", true);
  }
  const bus = jenisDari(k) === "bus";
  const a = 1 + Math.floor(Math.random() * 9), b = 1 + Math.floor(Math.random() * 9);
  F = { k, bus, kursi: new Map(), captcha: a + b, dibuka: Date.now(), total: 0, jadwal: null };
  const jadwal = D.jadwal_bus
    .filter((j) => j.id_kendaraan == id && j.status === "aktif" && tgl(j.tanggal_berangkat) >= hariIni())
    .sort((x, y) => (tgl(x.tanggal_berangkat) + x.jam_berangkat).localeCompare(tgl(y.tanggal_berangkat) + y.jam_berangkat));
  F.daftarJadwal = jadwal;
  const rute = D.rute.filter((r) => jadwal.some((j) => j.id_rute == r.id_rute));
  const f = (label, html) => `<label class="block text-sm font-bold">${label}<div class="mt-1 font-normal">${html}</div></label>`;

  modal(`
    <h3 class="pr-10 text-2xl font-extrabold">Pesan ${esc(k.nama_kendaraan)}</h3>
    <form id="formPesan" class="mt-5 space-y-6">
      <fieldset class="space-y-3"><legend class="mb-2 font-extrabold text-amber-600">1. Perjalanan</legend>
      ${bus ? (jadwal.length ? `
        <div class="grid gap-3 sm:grid-cols-2">
          ${f("Rute", `<select class="input" id="rute" required><option value="">Pilih rute</option>${rute.map((r) => `<option value="${esc(r.id_rute)}">${esc(r.kota_asal)} → ${esc(r.kota_tujuan)}</option>`).join("")}</select>`)}
          ${f("Tanggal berangkat", '<select class="input" id="tanggal" required disabled><option value="">Pilih rute dulu</option></select>')}
        </div>
        ${f("Jadwal", '<select class="input" id="jadwal" required disabled><option value="">Pilih tanggal dulu</option></select>')}
        ${f("Titik penjemputan", '<input class="input" name="lokasi_jemput" required maxlength="100" placeholder="Terminal / alamat">')}`
        : '<p class="rounded-xl bg-amber-50 p-4">Belum ada jadwal tersedia untuk bus ini.</p>') + '<div id="denah" aria-live="polite"></div>'
      : `
        <div class="grid gap-3 sm:grid-cols-2">
          ${f("Tanggal mulai", `<input type="date" class="input" name="tanggal_mulai" min="${hariIni()}" required>`)}
          ${f("Tanggal selesai", `<input type="date" class="input" name="tanggal_selesai" min="${hariIni()}" required>`)}
          ${f("Lokasi penjemputan", '<input class="input" name="lokasi_jemput" required maxlength="100">')}
          ${f("Lokasi pengembalian / tujuan", '<input class="input" name="tujuan" required maxlength="100">')}
          ${f("Jumlah penumpang", `<input type="number" class="input" name="jumlah_penumpang" min="1" max="${esc(k.kapasitas)}" value="1" required>`)}
        </div>`}
      </fieldset>
      <fieldset class="grid gap-3 sm:grid-cols-2"><legend class="mb-2 font-extrabold text-amber-600">2. Data pemesan</legend>
        ${f("Nama lengkap", '<input class="input" name="nama" required minlength="3" maxlength="100" autocomplete="name">')}
        ${f("Nomor KTP (16 digit)", '<input class="input" name="nomor_ktp" required pattern="\\d{16}" inputmode="numeric" maxlength="16">')}
        ${f("Nomor WhatsApp aktif", '<input class="input" name="nomor_whatsapp" required pattern="(\\+?62|0)8\\d{7,12}" inputmode="tel" placeholder="08xxxxxxxxxx">')}
        ${f("Email (opsional)", '<input type="email" class="input" name="email" maxlength="100">')}
      </fieldset>
      <fieldset class="space-y-3"><legend class="mb-2 font-extrabold text-amber-600">3. Pembayaran</legend>
      <select class="input" name="metode">
        <option value="transfer">Transfer bank (manual)</option>
        <option value="tunai">Tunai saat penjemputan</option>
      </select>
      <input name="website" tabindex="-1" autocomplete="off" class="absolute -left-[9999px]" aria-hidden="true">
        ${f(`Verifikasi anti-bot: ${a} + ${b} = ?`, '<input class="input" name="captcha" required inputmode="numeric">')}
      </fieldset>
      <div class="rounded-2xl bg-slate-950 p-5 text-white">
        <p id="rincian" class="text-sm text-slate-400">Lengkapi perjalanan untuk melihat biaya.</p>
        <p class="text-3xl font-extrabold text-amber-400" id="total">Rp0</p>
      </div>
      <button class="btn btn-utama w-full" ${bus && !jadwal.length ? "disabled" : ""}>Checkout</button>
    </form>`);

  $("#formPesan").addEventListener("input", hitung);
  $("#formPesan").addEventListener("submit", kirim);
  if (bus && jadwal.length) pasangPilihanBus();
}

function pasangPilihanBus() {
  const rute = $("#rute"), tanggal = $("#tanggal"), jadwal = $("#jadwal");
  const kosongkan = () => {
  F.kursi.clear();
  F.jadwal = null;

  // Sembunyikan denah sampai jadwal dipilih
  $("#denah").innerHTML = "";

  hitung();
};
  const opsi = (el, teks, list) => {
    el.innerHTML = `<option value="">${teks}</option>` + list.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
    el.disabled = !list.length;
  };
  rute.onchange = () => {
    const t = [...new Set(F.daftarJadwal.filter((j) => j.id_rute == rute.value).map((j) => tgl(j.tanggal_berangkat)))];
    opsi(tanggal, "Pilih tanggal", t.map((x) => [x, tglID(x)]));
    opsi(jadwal, "Pilih tanggal dulu", []);
    kosongkan();
  };
  tanggal.onchange = () => {
    const l = F.daftarJadwal.filter((j) => j.id_rute == rute.value && tgl(j.tanggal_berangkat) === tanggal.value);
    opsi(jadwal, "Pilih jadwal", l.map((j) => [j.id_jadwal, `Pukul ${jam(j.jam_berangkat)} · ${rupiah(j.harga_per_kursi)}`]));
    kosongkan();
  };
  jadwal.onchange = () => {
    kosongkan();
    F.jadwal = F.daftarJadwal.find((j) => j.id_jadwal == jadwal.value) || null;
    if (F.jadwal) denahKursi();
    hitung();
  };
}

async function kursiTerisi(idJadwal) {
  const [detailKursi, pesanan] = await Promise.all([api("detail_kursi"), api("pemesanan")]);
  const batal = new Set(pesanan.filter((p) => CONFIG.STATUS_BATAL.includes(p.status_pemesanan)).map((p) => String(p.id_pemesanan)));
  return new Set(detailKursi.filter((d) => d.id_jadwal == idJadwal && !batal.has(String(d.id_pemesanan))).map((d) => String(d.id_kursi)));
}

function gambarDenah(kursi, terisi, judul, pratinjau = false) {
  // 5 kursi terakhir menjadi deret belakang
  const depan = kursi.length >= 9 ? kursi.length - 5 : kursi.length;
  const tombol = (s) => `<button type="button" class="kursi" ${pratinjau ? "disabled" : `data-kursi="${esc(s.id_kursi)}"`} data-no="${esc(s.nomor_kursi)}" aria-pressed="false" ${terisi.has(String(s.id_kursi)) ? "disabled" : ""}>${esc(s.nomor_kursi)}</button>`;
  const pintu = '<div class="col-span-5 flex py-1"><span class="rounded-r-lg border-l-4 border-amber-500 bg-amber-100 px-2 py-2 text-[10px] font-bold text-amber-800">🚪 PINTU BELAKANG</span></div>';
  return `
    <p class="mb-2 text-sm font-bold">${judul}</p>
    <div class="mx-auto w-fit animate-muncul rounded-t-[3rem] rounded-b-2xl border-4 border-slate-300 bg-slate-100 p-3 ${pratinjau ? "pratinjau" : ""}">
      <div class="mb-4 flex justify-between border-b-2 border-dashed border-slate-300 px-2 pb-3 pt-1 text-xs font-bold text-slate-500"><span>🚪 PINTU DEPAN</span><span>🛞 SOPIR</span></div>
      <div class="grid grid-cols-[repeat(5,2.75rem)] gap-2">
        ${kursi.slice(0, depan).map((s, i) => (i % 4 === 2 ? "<span></span>" : "") + tombol(s)).join("")}
        ${depan < kursi.length ? pintu + kursi.slice(depan).map(tombol).join("") : ""}
      </div>
    </div>
    ${pratinjau ? "" : '<p class="mt-3 flex justify-center gap-4 text-xs text-slate-500"><span>⬜ Kosong</span><span>🟧 Dipilih</span><span>◼️ Terisi</span></p>'}`;
}

// Tata letak sementara dari kapasitas, sebelum jadwal dipilih
function pratinjauDenah() {
  const kursi = nomorKursi(Number(F.k.kapasitas) || 0).map((no) => ({ nomor_kursi: no }));
  $("#denah").innerHTML = gambarDenah(kursi, new Set(), "Denah kursi (pilih jadwal untuk memilih kursi)", true);
}


async function denahKursi() {
    const id = F.jadwal.id_jadwal;
    const wadah = $("#denah");

    wadah.innerHTML = `
        <div class="rounded-xl bg-slate-100 p-5 text-center">
            Memuat denah kursi...
        </div>
    `;

    try {
        const [semua, terisi] = await Promise.all([
            api("kursi"),
            kursiTerisi(id)
        ]);

        // Pastikan jadwal belum berubah
        if (F.jadwal?.id_jadwal != id) return;

        // Ambil kursi milik bus yang dipilih
        const kursi = semua
            .filter(s =>
                String(s.id_kendaraan) ===
                String(F.k.id_kendaraan)
            )
            .sort((a, b) =>
                String(a.nomor_kursi).localeCompare(
                    String(b.nomor_kursi),
                    "id",
                    { numeric: true }
                )
            );

        console.log("ID Bus:", F.k.id_kendaraan);
        console.log("ID Jadwal:", id);
        console.log("Semua kursi:", semua);
        console.log("Kursi bus:", kursi);
        console.log("Kursi terisi:", terisi);

        if (!kursi.length) {
            wadah.innerHTML = `
                <div class="rounded-xl bg-amber-50 p-4 text-amber-800">
                    <b>Denah kursi belum tersedia.</b>
                    <p class="mt-1 text-sm">
                        Admin perlu membuat kursi untuk bus ini.
                    </p>
                </div>
            `;
            return;
        }

        wadah.innerHTML = gambarDenah(
            kursi,
            terisi,
            `Pilih kursi (maks. ${CONFIG.MAKS_KURSI}) —
            tersisa ${kursi.filter(
                s => !terisi.has(String(s.id_kursi))
            ).length}`
        );

    } catch (e) {
        console.error("Gagal memuat denah:", e);

        wadah.innerHTML = `
            <div class="rounded-xl bg-rose-50 p-4 text-rose-700">
                Gagal memuat denah kursi.
                <p class="text-sm">${esc(e.message)}</p>
            </div>
        `;
    }
}

function hariSewa(a, b) {
  return a && b && b >= a ? Math.round((new Date(b) - new Date(a)) / 864e5) + 1 : 0;
}

function hitung() {
  const form = $("#formPesan");
  if (!form) return;
  let rinci = "Lengkapi perjalanan untuk melihat biaya.";
  F.total = 0;
  if (F.bus) {
    if (F.jadwal && F.kursi.size) {
      F.total = F.kursi.size * Number(F.jadwal.harga_per_kursi);
      rinci = `Kursi ${[...F.kursi.values()].join(", ")} · ${F.kursi.size} × ${rupiah(F.jadwal.harga_per_kursi)}`;
    }
  } else {
    const hari = hariSewa(form.tanggal_mulai.value, form.tanggal_selesai.value);
    if (hari) {
      F.total = hari * Number(F.k.harga_per_hari);
      rinci = `${hari} hari × ${rupiah(F.k.harga_per_hari)}`;
    }
  }
  $("#rincian").textContent = rinci;
  $("#total").textContent = rupiah(F.total);
}

const kodeBooking = () =>
  "JT-" + [...crypto.getRandomValues(new Uint8Array(8))].map((n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32]).join("");

async function simpanPelanggan(data) {
  const lama = (await api("pelanggan")).find((p) => p.nomor_ktp === data.nomor_ktp);
  return lama ? api(`pelanggan/${lama.id_pelanggan}`, "PUT", data) : api("pelanggan", "POST", data);
}

async function kirim(e) {
  e.preventDefault();
  const form = e.target, tombol = $("button.btn-utama", form);
  const v = Object.fromEntries(new FormData(form));
  if (v.website || Date.now() - F.dibuka < 3000) return toast("Pengiriman terlalu cepat, coba lagi.", true);
  if (Number(v.captcha) !== F.captcha) return toast("Jawaban verifikasi salah.", true);
  if (Date.now() - Number(localStorage.getItem("pesanTerakhir") || 0) < 30000) return toast("Tunggu 30 detik sebelum memesan lagi.", true);
  if (F.bus && !F.kursi.size) return toast("Pilih minimal satu kursi.", true);
  if (!F.total) return toast("Periksa tanggal: selesai tidak boleh sebelum mulai.", true);

  tombol.disabled = true;
  tombol.textContent = "Memproses...";
  const dibuat = []; // untuk dibatalkan jika salah satu langkah gagal
  try {
    // Cek ulang ketersediaan tepat sebelum menyimpan
    if (F.bus) {
      const terisi = await kursiTerisi(F.jadwal.id_jadwal);
      if ([...F.kursi.keys()].some((id) => terisi.has(id))) {
        F.kursi.clear();
        denahKursi();
        hitung();
        throw new Error("Kursi baru saja dipesan orang lain. Silakan pilih ulang.");
      }
    } else {
      const bentrok = (await api("pemesanan")).some((p) =>
        p.id_kendaraan == F.k.id_kendaraan && !CONFIG.STATUS_BATAL.includes(p.status_pemesanan) && p.status_pemesanan !== "selesai" &&
        tgl(p.tanggal_mulai) <= v.tanggal_selesai && tgl(p.tanggal_selesai) >= v.tanggal_mulai);
      if (bentrok) throw new Error("Mobil sudah dipesan pada tanggal tersebut.");
    }

    const pelanggan = await simpanPelanggan({
      nama: v.nama.trim(), nomor_ktp: v.nomor_ktp, nomor_whatsapp: normalWA(v.nomor_whatsapp), email: v.email || null,
    });
    const r = F.bus && D.rute.find((x) => x.id_rute == F.jadwal.id_rute);
    const pesanan = await api("pemesanan", "POST", {
      kode_booking: kodeBooking(),
      id_pelanggan: pelanggan.id_pelanggan,
      id_kendaraan: F.k.id_kendaraan,
      id_jadwal: F.bus ? F.jadwal.id_jadwal : null,
      jenis_pemesanan: F.bus ? "bus" : "mobil",
      tanggal_mulai: F.bus ? tgl(F.jadwal.tanggal_berangkat) : v.tanggal_mulai,
      tanggal_selesai: F.bus ? tgl(F.jadwal.tanggal_berangkat) : v.tanggal_selesai,
      lokasi_jemput: v.lokasi_jemput.trim(),
      tujuan: F.bus ? r.kota_tujuan : v.tujuan.trim(),
      jumlah_penumpang: F.bus ? F.kursi.size : Number(v.jumlah_penumpang),
      total_harga: F.total,
status_pemesanan: "menunggu_pembayaran",    });
    dibuat.push(`pemesanan/${pesanan.id_pemesanan}`);
    for (const idKursi of F.kursi.keys()) {
      const d = await api("detail_kursi", "POST", { id_pemesanan: pesanan.id_pemesanan, id_jadwal: F.jadwal.id_jadwal, id_kursi: Number(idKursi) });
      dibuat.push(`detail_kursi/${d.id_detail_kursi}`);
    }
    await api("pembayaran", "POST", {
    id_pemesanan: pesanan.id_pemesanan,
    metode_pembayaran: v.metode,
    jumlah_bayar: F.total,
    status_pembayaran: "belum_bayar",    });
    localStorage.setItem("pesanTerakhir", Date.now());
    await tiket(pesanan.kode_booking);
    toast("Pesanan tersimpan. Catat kode booking Anda.");
  } catch (err) {
    for (const p of dibuat.reverse()) await api(p, "DELETE").catch(() => {});
    toast(err.message, true);
    tombol.disabled = false;
    tombol.textContent = "Checkout";
  }
}

/* ---------- TIKET / CEK STATUS ---------- */
async function tiket(kode, wa) {
  const [pesanan, pelanggan, bayar, detailKursi, kursi, jadwal, kendaraan] = await Promise.all(
    ["pemesanan", "pelanggan", "pembayaran", "detail_kursi", "kursi", "jadwal_bus", "kendaraan"].map((n) => api(n)));
  const p = pesanan.find((x) => x.kode_booking === kode);
  const c = p && pelanggan.find((x) => x.id_pelanggan == p.id_pelanggan);
  // Pesan error disamakan agar kode booking tidak bisa ditebak-tebak
  if (!p || (wa !== undefined && normalWA(c?.nomor_whatsapp) !== normalWA(wa))) throw new Error("Data pesanan tidak cocok.");
  const b = bayar.find((x) => x.id_pemesanan == p.id_pemesanan);
  const k = kendaraan.find((x) => x.id_kendaraan == p.id_kendaraan);
  const j = jadwal.find((x) => x.id_jadwal == p.id_jadwal);
  const no = detailKursi.filter((d) => d.id_pemesanan == p.id_pemesanan).map((d) => kursi.find((s) => s.id_kursi == d.id_kursi)?.nomor_kursi);
  const lunas = b?.status_pembayaran === "terverifikasi";
  const batal = CONFIG.STATUS_BATAL.includes(p.status_pemesanan);
  const perluBukti = b && !lunas && !batal && b.metode_pembayaran !== "tunai";
  const baris = (l, v) => `<div class="flex justify-between gap-4 border-b border-dashed py-2"><span class="text-slate-500">${l}</span><b class="text-right">${v}</b></div>`;

  modal(`
    <p class="text-sm font-bold text-amber-600">${lunas && !batal ? "E-TIKET" : "INVOICE"} · ${esc(CONFIG.NAMA_USAHA)}</p>
    <h3 class="text-3xl font-extrabold tracking-wider" id="kode">${esc(p.kode_booking)}</h3>
    <div class="my-3 flex gap-2">${badge(p.status_pemesanan)} ${badge(b?.status_pembayaran)}</div>
    <div class="text-sm">
      ${baris("Nama", esc(c?.nama))}
      ${baris("Kendaraan", esc(k?.nama_kendaraan))}
      ${baris("Tanggal", tglID(p.tanggal_mulai) + (tgl(p.tanggal_selesai) !== tgl(p.tanggal_mulai) ? " – " + tglID(p.tanggal_selesai) : "") + (j ? " · " + jam(j.jam_berangkat) : ""))}
      ${baris("Rute", `${esc(p.lokasi_jemput)} → ${esc(p.tujuan)}`)}
      ${no.length ? baris("Kursi", esc(no.join(", "))) : ""}
      ${baris("Metode", esc(String(b?.metode_pembayaran || "-").replace(/_/g, " ")))}
      ${baris("Total", rupiah(p.total_harga))}
    </div>
    <div id="qr" class="mt-4 flex justify-center"></div>
    ${perluBukti ? `<div class="no-print mt-4 rounded-2xl bg-amber-50 p-4">
      <p class="text-sm">Bayar <b>${rupiah(p.total_harga)}</b> ke ${esc(CONFIG.REKENING)}, lalu unggah buktinya.</p>
      ${b.bukti_pembayaran ? '<p class="mt-1 text-sm font-bold text-emerald-700">Bukti sudah diunggah.</p>' : ""}
      <input type="file" id="bukti" accept="image/jpeg,image/png,image/webp" class="mt-3 w-full text-sm" aria-label="Bukti pembayaran"></div>` : ""}
    <div class="no-print mt-5 flex flex-wrap gap-2">
      <button class="btn btn-gelap" id="cetak">Cetak / simpan PDF</button>
      <a class="btn bg-emerald-500 text-white" target="_blank" rel="noopener" href="${linkWA(c?.nomor_whatsapp, `Pesanan ${p.kode_booking} di ${CONFIG.NAMA_USAHA}\n${k?.nama_kendaraan}, ${tglID(p.tanggal_mulai)}\nTotal ${rupiah(p.total_harga)}\nStatus: ${p.status_pemesanan}`)}">Simpan ke WhatsApp saya</a>
    </div>`, "max-w-lg");

  if (window.QRCode && lunas && !batal) new QRCode($("#qr"), { text: p.kode_booking, width: 130, height: 130 });
  $("#cetak").onclick = () => window.print();
  $("#bukti")?.addEventListener("change", async (e) => {
    try {
      const data = await kompresGambar(e.target.files[0]);
      await api(`pembayaran/${b.id_pembayaran}`, "PUT", {
        bukti_pembayaran: data, status_pembayaran: "menunggu_verifikasi", tanggal_bayar: new Date().toISOString(),
      });
      await tiket(kode, c.nomor_whatsapp);
      toast("Bukti terkirim, menunggu verifikasi admin.");
    } catch (err) { toast(err.message, true); }
  });
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-detail],[data-pesan],[data-jenis],[data-pilih],[data-kursi]");
  if (!t) return;
  const d = t.dataset;
  if (d.detail) detail(d.detail);
  else if (d.pesan) formPesan(d.pesan);
  else if (d.kursi) {
    if (F.kursi.has(d.kursi)) F.kursi.delete(d.kursi);
    else if (F.kursi.size < CONFIG.MAKS_KURSI) F.kursi.set(d.kursi, d.no);
    else return toast(`Maksimal ${CONFIG.MAKS_KURSI} kursi.`, true);
    t.setAttribute("aria-pressed", F.kursi.has(d.kursi));
    hitung();
  } else {
    filterJenis = d.jenis ?? d.pilih;
    $$("#filter button").forEach((b) => (b.className = `btn ${b.dataset.jenis === filterJenis ? "btn-gelap" : "btn-garis"}`));
    tampilArmada();
    if (d.pilih) $("#armada").scrollIntoView();
  }
});

$("#formCek").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target));
  try { await tiket(v.kode.trim().toUpperCase(), v.wa); } catch (err) { toast(err.message, true); }
});

muat();
