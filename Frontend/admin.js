
const TABEL = [
  "pelanggan",
  "kategori_kendaraan",
  "sopir",
  "kendaraan",
  "rute",
  "jadwal_bus",
  "kursi",
  "pemesanan",
  "detail_kursi",
  "pembayaran"
];

const D = {};
let halaman = "dashboard";

const MENU = {
  dashboard: "Dashboard",
  pemesanan: "Pemesanan",
  kendaraan: "Kendaraan",
  kategori_kendaraan: "Kategori",
  rute: "Rute & Tarif",
  jadwal_bus: "Jadwal Bus",
  kursi: "Kursi Bus",
  sopir: "Sopir",
  pelanggan: "Pelanggan",
  laporan: "Laporan",
  template: "Template WA",
};

const cari = (tabel, kolom, nilai) =>
  D[tabel].find((x) => x[kolom] == nilai);

const namaKendaraan = (id) =>
  cari("kendaraan", "id_kendaraan", id)?.nama_kendaraan || "-";

const namaRute = (id) => {
  const r = cari("rute", "id_rute", id);
  return r ? `${r.kota_asal} → ${r.kota_tujuan}` : "-";
};

const bayarDari = (p) =>
  cari("pembayaran", "id_pemesanan", p.id_pemesanan);

/* ---------- DEFINISI FORM CRUD ---------- */

const opsi = (tabel, id, label) =>
  () => D[tabel].map((x) => [x[id], label(x)]);

const status = (t) =>
  () => CONFIG.STATUS[t].map((s) => [s, s]);

const FORM = {
  kategori_kendaraan: {
    id: "id_kategori",
    f: [
      ["nama_kategori", "Nama kategori"],
      ["deskripsi", "Deskripsi", "area"]
    ]
  },

  sopir: {
    id: "id_sopir",
    f: [
      ["nama_sopir", "Nama"],
      ["nomor_telepon", "Telepon"],
      ["status", "Status", "select", status("sopir")]
    ]
  },

  kendaraan: {
    id: "id_kendaraan",
    f: [
      ["nama_kendaraan", "Nama"],
      ["jenis", "Jenis", "select", () => [
        ["mobil", "mobil"],
        ["bus", "bus"]
      ]],
      [
        "id_kategori",
        "Kategori",
        "select",
        opsi("kategori_kendaraan", "id_kategori", (x) => x.nama_kategori)
      ],
      [
        "id_sopir",
        "Sopir",
        "select?",
        opsi("sopir", "id_sopir", (x) => x.nama_sopir)
      ],
      ["nomor_polisi", "Nomor polisi"],
      ["kapasitas", "Kapasitas", "number"],
      ["harga_per_hari", "Harga per hari", "number"],
      ["status", "Status", "select", status("kendaraan")],
      ["fasilitas", "Fasilitas (pisahkan dengan koma)", "area?"],
      ["deskripsi", "Deskripsi", "area?"],
      ["gambar", "Foto", "gambar"]
    ]
  },

  rute: {
    id: "id_rute",
    f: [
      ["kota_asal", "Kota asal"],
      ["kota_tujuan", "Kota tujuan"],
      ["jarak_km", "Jarak (km)", "number"],
      ["tarif_dasar", "Tarif dasar", "number"],
      ["status", "Status", "select", status("rute")]
    ]
  },

  jadwal_bus: {
    id: "id_jadwal",
    f: [
      [
        "id_kendaraan",
        "Bus",
        "select",
        () => D.kendaraan
          .filter((k) => String(k.jenis).toLowerCase() === "bus")
          .map((k) => [
            k.id_kendaraan,
            `${k.nama_kendaraan} (${k.nomor_polisi})`
          ])
      ],
      [
        "id_rute",
        "Rute",
        "select",
        () => D.rute
          .filter((r) => r.status !== "nonaktif")
          .map((r) => [
            r.id_rute,
            `${r.kota_asal} → ${r.kota_tujuan}`
          ])
      ],
      ["tanggal_berangkat", "Tanggal", "date"],
      ["jam_berangkat", "Jam", "time"],
      ["harga_per_kursi", "Harga per kursi", "number"],
      ["status", "Status", "select", status("jadwal")]
    ]
  },

  kursi: {
    id: "id_kursi",
    f: [
      [
        "id_kendaraan",
        "Bus",
        "select",
        () => FORM.jadwal_bus.f[0][3]()
      ],
      ["nomor_kursi", "Nomor kursi"]
    ]
  },

  pelanggan: {
    id: "id_pelanggan",
    f: [
      ["nama", "Nama"],
      ["nomor_ktp", "Nomor KTP"],
      ["nomor_whatsapp", "WhatsApp"],
      ["email", "Email", "email?"]
    ]
  }
};

/* ---------- MUAT DATA ---------- */

async function muat() {
  $("#isi").innerHTML =
    '<div class="h-60 animate-pulse rounded-3xl bg-slate-200"></div>';

  try {
    const hasil = await Promise.all(
      TABEL.map((t) => api(t))
    );

    TABEL.forEach((t, i) => {
      D[t] = hasil[i];
    });

    render();

  } catch (e) {
    $("#isi").innerHTML = `
      <p class="rounded-2xl bg-rose-50 p-6 text-rose-700">
        ${esc(e.message)}
      </p>
    `;
  }
}

/* ---------- RENDER ---------- */

function render() {
  $("#judul").textContent = MENU[halaman];

  $("#menu").innerHTML = Object.entries(MENU)
    .map(([k, v]) => `
      <button
        data-menu="${k}"
        class="whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
          k === halaman
            ? "bg-amber-500 text-slate-950"
            : "hover:bg-white/10"
        }">
        ${v}
      </button>
    `)
    .join("");

  const isi = $("#isi");

  isi.className = "animate-naik";
  void isi.offsetWidth;

  ({
    dashboard,
    pemesanan: daftarPesanan,
    laporan,
    template: halTemplate
  }[halaman] || halCRUD)();
}

/* ---------- TABEL HTML ---------- */

const tabelHTML = (kepala, baris) => `
  <div class="overflow-x-auto rounded-2xl bg-white shadow-sm">
    <table class="w-full text-left text-sm">
      <thead class="bg-slate-50 text-xs uppercase text-slate-500">
        <tr>
          ${kepala.map((k) => `<th class="px-4 py-3">${k}</th>`).join("")}
        </tr>
      </thead>

      <tbody>
        ${
          baris.length
            ? baris.map((r) => `
              <tr class="border-t transition hover:bg-amber-50/50">
                ${r.map((c) => `<td class="px-4 py-3">${c}</td>`).join("")}
              </tr>
            `).join("")
            : `
              <tr>
                <td class="p-6 text-slate-500" colspan="${kepala.length}">
                  Belum ada data.
                </td>
              </tr>
            `
        }
      </tbody>
    </table>
  </div>
`;

const lunas = () =>
  D.pembayaran.filter(
    (b) => b.status_pembayaran === "terverifikasi"
  );

const jumlah = (l, k) =>
  l.reduce((a, x) => a + Number(x[k] || 0), 0);

/* ---------- DASHBOARD ---------- */

function dashboard() {
  const statusMenunggu = [
    "menunggu_pembayaran",
    "menunggu_verifikasi"
  ];

  const kartu = [
    ["Total pemesanan", D.pemesanan.length],

    [
      "Menunggu persetujuan",
      D.pemesanan.filter((p) =>
        statusMenunggu.includes(p.status_pemesanan)
      ).length
    ],

    [
      "Perlu verifikasi bayar",
      D.pembayaran.filter(
        (b) => b.status_pembayaran === "menunggu_verifikasi"
      ).length
    ],

    [
      "Pendapatan (lunas)",
      rupiah(jumlah(lunas(), "jumlah_bayar"))
    ]
  ];

  const bulan = [...Array(6)].map((_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 5 + i);
    return d;
  });

  const nilai = bulan.map((d) =>
    jumlah(
      lunas().filter(
        (b) =>
          tgl(b.tanggal_bayar).slice(0, 7) ===
          tgl(d.toISOString()).slice(0, 7)
      ),
      "jumlah_bayar"
    )
  );

  const maks = Math.max(...nilai, 1);

  $("#isi").innerHTML = `
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      ${kartu.map(([l, v], i) => `
        <div
          class="animate-naik rounded-2xl bg-white p-5 shadow-sm"
          style="animation-delay:${i * 80}ms">

          <p class="text-sm text-slate-500">${l}</p>
          <p class="mt-2 text-2xl font-extrabold">${esc(v)}</p>

        </div>
      `).join("")}
    </div>

    <div class="mt-6 rounded-2xl bg-white p-5 shadow-sm">
      <h2 class="font-bold">Pendapatan 6 bulan terakhir</h2>

      <div class="mt-4 flex h-52 items-end gap-3">
        ${bulan.map((d, i) => `
          <div
            class="flex h-full flex-1 flex-col items-center justify-end gap-1"
            title="${rupiah(nilai[i])}">

            <span class="text-[10px] text-slate-500">
              ${
                nilai[i]
                  ? (nilai[i] / 1e6).toLocaleString("id-ID", {
                      maximumFractionDigits: 1
                    }) + " jt"
                  : ""
              }
            </span>

            <div
              class="w-full animate-muncul rounded-t-lg bg-amber-500"
              style="height:${(nilai[i] / maks) * 80}%;min-height:4px">
            </div>

            <span class="text-xs">
              ${d.toLocaleDateString("id-ID", { month: "short" })}
            </span>

          </div>
        `).join("")}
      </div>
    </div>
  `;
}

/* ---------- PEMESANAN ---------- */

let saring = "";

function daftarPesanan() {
  const list = D.pemesanan.filter(
    (p) => !saring || p.status_pemesanan === saring
  );

  $("#isi").innerHTML = `
    <select
      id="saring"
      class="input mb-4 !w-auto"
      aria-label="Saring status">

      <option value="">Semua status</option>

      ${CONFIG.STATUS.pemesanan.map((s) => `
        <option value="${esc(s)}" ${
          s === saring ? "selected" : ""
        }>
          ${s}
        </option>
      `).join("")}

    </select>

    ${tabelHTML(
      [
        "Kode",
        "Pelanggan",
        "Kendaraan",
        "Tanggal",
        "Total",
        "Pesanan",
        "Bayar",
        ""
      ],

      list.map((p) => [
        `<b>${esc(p.kode_booking)}</b>`,
        esc(
          cari("pelanggan", "id_pelanggan", p.id_pelanggan)?.nama
        ),
        esc(namaKendaraan(p.id_kendaraan)),
        tglID(p.tanggal_mulai),
        rupiah(p.total_harga),
        badge(p.status_pemesanan),
        badge(bayarDari(p)?.status_pembayaran),
        `
          <button
            class="btn btn-garis"
            data-lihat="${esc(p.id_pemesanan)}">
            Detail
          </button>
        `
      ])
    )}
  `;

  $("#saring").onchange = (e) => {
    saring = e.target.value;
    daftarPesanan();
  };
}

/* ---------- TEMPLATE WHATSAPP ---------- */

const TEMPLATE_AWAL = {
  konfirmasi:
    "Halo {nama}, pesanan {kode} ({kendaraan}, {tanggal}) sudah DIKONFIRMASI. Total {total}. Terima kasih.",

  tagihan:
    "Halo {nama}, mohon selesaikan pembayaran {total} untuk pesanan {kode} ke {rekening}.",

  tolak:
    "Halo {nama}, mohon maaf pesanan {kode} tidak dapat kami proses.",
};

function ambilTemplate() {
  try {
    return {
      ...TEMPLATE_AWAL,
      ...JSON.parse(localStorage.getItem("templateWA"))
    };
  } catch {
    return { ...TEMPLATE_AWAL };
  }
}

function pesanWA(jenis, p) {
  const data = {
    nama: cari("pelanggan", "id_pelanggan", p.id_pelanggan)?.nama,
    kode: p.kode_booking,
    kendaraan: namaKendaraan(p.id_kendaraan),
    tanggal: tglID(p.tanggal_mulai),
    total: rupiah(p.total_harga),
    rekening: CONFIG.REKENING
  };

  return ambilTemplate()[jenis].replace(
    /\{(\w+)\}/g,
    (m, k) => data[k] ?? m
  );
}

/* ---------- ALUR STATUS PEMESANAN ---------- */

const LANJUT = {
  menunggu_pembayaran: [
    ["dikonfirmasi", "Terima"],
    ["ditolak", "Tolak"]
  ],

  menunggu_verifikasi: [
    ["dikonfirmasi", "Terima"],
    ["ditolak", "Tolak"]
  ],

  dikonfirmasi: [
    ["berlangsung", "Mulai perjalanan"],
    ["dibatalkan", "Batalkan"]
  ],

  berlangsung: [
    ["selesai", "Selesaikan"]
  ]
};

/* ---------- DETAIL PEMESANAN ---------- */

function lihat(id) {
  const p = cari("pemesanan", "id_pemesanan", id);

  if (!p) {
    toast("Data pemesanan tidak ditemukan.", true);
    return;
  }

  const c =
    cari("pelanggan", "id_pelanggan", p.id_pelanggan) || {};

  const b = bayarDari(p);

  const no = D.detail_kursi
    .filter((d) => d.id_pemesanan == id)
    .map(
      (d) =>
        cari("kursi", "id_kursi", d.id_kursi)?.nomor_kursi
    );

  const info = [
    ["Nama", c.nama],
    ["KTP", c.nomor_ktp],
    ["WhatsApp", c.nomor_whatsapp],
    ["Email", c.email || "-"],
    ["Kendaraan", namaKendaraan(p.id_kendaraan)],
    [
      "Tanggal",
      `${tglID(p.tanggal_mulai)} – ${tglID(p.tanggal_selesai)}`
    ],
    ["Jemput", p.lokasi_jemput],
    ["Tujuan", p.tujuan],
    ["Penumpang", p.jumlah_penumpang],
    ["Kursi", no.join(", ") || "-"],
    ["Total", rupiah(p.total_harga)],
    ["Metode", b?.metode_pembayaran || "-"]
  ];

  const bisaVerifikasi =
    b &&
    b.status_pembayaran === "menunggu_verifikasi" &&
    !CONFIG.STATUS_BATAL.includes(p.status_pemesanan);

  modal(`
    <h3 class="text-2xl font-extrabold">
      ${esc(p.kode_booking)}
    </h3>

    <div class="my-3 flex gap-2">
      ${badge(p.status_pemesanan)}
      ${badge(b?.status_pembayaran)}
    </div>

    <dl class="grid grid-cols-2 gap-3 text-sm">
      ${info.map(([l, v]) => `
        <div>
          <dt class="text-slate-500">${l}</dt>
          <dd class="font-bold break-words">${esc(v)}</dd>
        </div>
      `).join("")}
    </dl>

    ${
      gambarAman(b?.bukti_pembayaran)
        ? `
          <img
            src="${esc(b.bukti_pembayaran)}"
            alt="Bukti pembayaran"
            class="mt-4 max-h-80 rounded-xl border">
        `
        : `
          <p class="mt-4 text-sm text-slate-500">
            Belum ada bukti pembayaran.
          </p>
        `
    }

    <div class="mt-5 flex flex-wrap gap-2">

      ${(LANJUT[p.status_pemesanan] || [])
        .map(([s, l]) => `
          <button
            class="btn ${
              CONFIG.STATUS_BATAL.includes(s)
                ? "bg-rose-600 text-white"
                : "btn-gelap"
            }"
            data-status="${s}">
            ${l}
          </button>
        `).join("")}

      ${
        bisaVerifikasi
          ? `
            <button
              class="btn bg-emerald-600 text-white"
              data-bayar="terverifikasi">
              Verifikasi pembayaran
            </button>

            <button
              class="btn btn-garis"
              data-bayar="ditolak">
              Tolak bukti
            </button>
          `
          : ""
      }

    </div>

    <div class="mt-4 flex flex-wrap gap-2">
      ${Object.keys(TEMPLATE_AWAL).map((t) => `
        <a
          class="btn btn-garis"
          target="_blank"
          rel="noopener"
          href="${linkWA(c.nomor_whatsapp, pesanWA(t, p))}">
          WA ${t}
        </a>
      `).join("")}
    </div>
  `);

  $("#modal").addEventListener("click", async (e) => {
    const t = e.target.closest("[data-status],[data-bayar]");

    if (!t) return;

    const { status: s, bayar } = t.dataset;

    if (
      s === "dikonfirmasi" &&
      b?.status_pembayaran !== "terverifikasi" &&
      b?.metode_pembayaran !== "tunai" &&
      !confirm("Pembayaran belum terverifikasi. Tetap terima?")
    ) {
      return;
    }

    if (
      CONFIG.STATUS_BATAL.includes(s) &&
      !confirm("Yakin? Kursi pesanan ini akan dilepas.")
    ) {
      return;
    }

    t.disabled = true;

    try {
      if (bayar) {
        const sekarang = new Date().toISOString();

        const dataPembayaran = {
          status_pembayaran: bayar,
          diverifikasi_pada: sekarang,

          tanggal_bayar:
            bayar === "terverifikasi"
              ? (b.tanggal_bayar || sekarang)
              : b.tanggal_bayar
        };

        await api(
          `pembayaran/${b.id_pembayaran}`,
          "PUT",
          dataPembayaran
        );

      } else {
        await api(
          `pemesanan/${id}`,
          "PUT",
          {
            status_pemesanan: s
          }
        );

        if (CONFIG.STATUS_BATAL.includes(s)) {
          for (const d of D.detail_kursi.filter(
            (x) => x.id_pemesanan == id
          )) {
            await api(
              `detail_kursi/${d.id_detail_kursi}`,
              "DELETE"
            );
          }
        }
      }

      await muat();
      lihat(id);
      toast("Tersimpan.");

    } catch (err) {
      console.error("Gagal menyimpan:", err);
      toast(err.message, true);
      t.disabled = false;
    }
  });
}

/* ---------- CRUD UMUM ---------- */

function tampilSel(kolom, v) {
  if (kolom === "id_kendaraan") {
    return esc(namaKendaraan(v));
  }

  if (kolom === "id_rute") {
    return esc(namaRute(v));
  }

  if (kolom === "id_kategori") {
    return esc(
      cari("kategori_kendaraan", "id_kategori", v)?.nama_kategori || "-"
    );
  }

  if (kolom === "status") {
    return badge(v);
  }

  if (kolom === "tanggal_berangkat") {
    return tglID(v);
  }

  if (/harga|tarif/.test(kolom)) {
    return rupiah(v);
  }

  return esc(v);
}

function halCRUD() {
  const { id, f } = FORM[halaman];

  const kolom = f
    .filter(([, , t]) =>
      !["area", "area?", "gambar"].includes(t) &&
      t !== "select?"
    )
    .slice(0, 7);

  $("#isi").innerHTML = `
    <div class="mb-4 flex flex-wrap gap-2">

      <button class="btn btn-utama" data-ubah="">
        + Tambah
      </button>

      ${
        halaman === "kursi"
          ? `
            <button class="btn btn-gelap" id="buatKursi">
              Buat kursi otomatis
            </button>
          `
          : ""
      }

    </div>

    ${tabelHTML(
      [...kolom.map((k) => k[1]), "Aksi"],

      D[halaman].map((x) => [
        ...kolom.map(([k]) => tampilSel(k, x[k])),

        `
          <div class="flex gap-2">

            <button
              class="btn btn-garis"
              data-ubah="${esc(x[id])}">
              Ubah
            </button>

            <button
              class="btn bg-rose-50 text-rose-700"
              data-hapus="${esc(x[id])}">
              Hapus
            </button>

          </div>
        `
      ])
    )}
  `;

  $("#buatKursi")?.addEventListener(
    "click",
    formKursiOtomatis
  );
}

/* ---------- INPUT FORM ---------- */

function input([k, label, tipe = "text", pilihan], v = "") {
  const wajib =
    tipe.endsWith("?") || tipe === "gambar"
      ? ""
      : "required";

  const t = tipe.replace("?", "");

  let el;

  if (t === "select") {
    el = `
      <select class="input" name="${k}" ${wajib}>
        <option value="">Pilih</option>

        ${pilihan().map(([a, b]) => `
          <option
            value="${esc(a)}"
            ${String(a) === String(v ?? "") ? "selected" : ""}>
            ${esc(b)}
          </option>
        `).join("")}

      </select>
    `;

  } else if (t === "area") {
    el = `
      <textarea
        class="input"
        name="${k}"
        rows="2"
        ${wajib}>${esc(v)}</textarea>
    `;

  } else if (t === "gambar") {
    el = `
      <input
        class="input"
        name="gambar"
        value="${esc(v)}"
        placeholder="URL gambar (https://...) atau unggah di bawah">

      <input
        type="file"
        id="unggah"
        accept="image/jpeg,image/png,image/webp"
        class="mt-2 text-sm">
    `;

  } else {
    el = `
      <input
        class="input"
        type="${t}"
        name="${k}"
        value="${esc(
          t === "date"
            ? tgl(v)
            : t === "time"
              ? jam(v)
              : v
        )}"
        ${wajib}
        ${t === "number" ? 'min="0" step="any"' : ""}>
    `;
  }

  return `
    <label class="block text-sm font-bold ${
      t === "area" || t === "gambar"
        ? "sm:col-span-2"
        : ""
    }">

      ${label}

      <div class="mt-1 font-normal">
        ${el}
      </div>

    </label>
  `;
}

/* ---------- FORM CRUD ---------- */

function formCRUD(idData) {
  const { id, f } = FORM[halaman];

  const lama = idData
    ? cari(halaman, id, idData)
    : {};

  modal(`
    <h3 class="mb-4 text-xl font-extrabold">
      ${idData ? "Ubah" : "Tambah"} ${MENU[halaman]}
    </h3>

    <form
      id="formCRUD"
      class="grid gap-3 sm:grid-cols-2">

      ${f.map((x) => input(x, lama[x[0]] ?? "")).join("")}

      <button class="btn btn-gelap sm:col-span-2">
        Simpan
      </button>

    </form>
  `);

  $("#unggah")?.addEventListener("change", async (e) => {
    try {
      if (!e.target.files[0]) return;

      $('[name="gambar"]').value =
        await kompresGambar(e.target.files[0]);

      toast("Foto siap disimpan.");

    } catch (err) {
      toast(err.message, true);
    }
  });

  $("#formCRUD").onsubmit = async (e) => {
    e.preventDefault();

    const data = Object.fromEntries(
      new FormData(e.target)
    );

    for (const k in data) {
      if (data[k] === "") {
        data[k] = null;
      }
    }

    try {
      await api(
        idData
          ? `${halaman}/${idData}`
          : halaman,

        idData ? "PUT" : "POST",

        data
      );

      tutupModal();
      await muat();
      toast("Tersimpan.");

    } catch (err) {
      toast(err.message, true);
    }
  };
}

/* ---------- KURSI OTOMATIS ---------- */

function formKursiOtomatis() {
  modal(`
    <h3 class="mb-4 text-xl font-extrabold">
      Buat kursi otomatis
    </h3>

    <form id="formAuto" class="space-y-3">

      ${input(FORM.kursi.f[0])}

      ${input(["jumlah", "Jumlah kursi", "number"])}

      <p class="text-sm text-slate-500">
        Susunan 2-2 dan 5 kursi berderet di belakang (A–E).
        Kursi yang sudah ada dilewati.
      </p>

      <button class="btn btn-gelap w-full">
        Buat
      </button>

    </form>
  `);

  $("#formAuto").onsubmit = async (e) => {
    e.preventDefault();

    const v = Object.fromEntries(
      new FormData(e.target)
    );

    const n = Number(v.jumlah);

    if (!(n >= 1 && n <= 80)) {
      return toast("Jumlah kursi 1–80.", true);
    }

    $("button.btn-gelap", e.target).disabled = true;

    const ada = new Set(
      D.kursi
        .filter((s) => s.id_kendaraan == v.id_kendaraan)
        .map((s) => s.nomor_kursi)
    );

    try {
      for (const no of nomorKursi(n)) {
        if (!ada.has(no)) {
          await api("kursi", "POST", {
            id_kendaraan: v.id_kendaraan,
            nomor_kursi: no
          });
        }
      }

      tutupModal();
      toast("Kursi dibuat.");

    } catch (err) {
      toast(err.message, true);
    }

    await muat();
  };
}

/* ---------- LAPORAN ---------- */

let dari = "";
let sampai = "";

function laporan() {
  const list = D.pemesanan.filter(
    (p) =>
      (!dari || tgl(p.tanggal_mulai) >= dari) &&
      (!sampai || tgl(p.tanggal_mulai) <= sampai)
  );

  const total = list.reduce((a, p) => {
    const b = bayarDari(p);

    return a + (
      b?.status_pembayaran === "terverifikasi"
        ? Number(b.jumlah_bayar)
        : 0
    );
  }, 0);

  const data = list.map((p) => {
    const b = bayarDari(p);

    return [
      p.kode_booking,
      tgl(p.tanggal_mulai),
      p.jenis_pemesanan,
      namaKendaraan(p.id_kendaraan),
      p.status_pemesanan,
      b?.status_pembayaran || "-",
      Number(p.total_harga)
    ];
  });

  const kepala = [
    "Kode",
    "Tanggal",
    "Jenis",
    "Kendaraan",
    "Pesanan",
    "Bayar",
    "Total"
  ];

  $("#isi").innerHTML = `
    <div class="mb-4 flex flex-wrap items-end gap-3">

      <label class="text-sm">
        Dari
        <input
          type="date"
          id="dari"
          class="input"
          value="${dari}">
      </label>

      <label class="text-sm">
        Sampai
        <input
          type="date"
          id="sampai"
          class="input"
          value="${sampai}">
      </label>

      <button class="btn btn-gelap" id="csv">
        Unduh CSV
      </button>

    </div>

    <p class="mb-4 text-lg">
      ${list.length} transaksi ·
      Pendapatan lunas <b>${rupiah(total)}</b>
    </p>

    ${tabelHTML(
      kepala,

      data.map((r) =>
        r.map((c, i) =>
          i === 6
            ? rupiah(c)
            : esc(c)
        )
      )
    )}
  `;

  $("#dari").onchange = (e) => {
    dari = e.target.value;
    laporan();
  };

  $("#sampai").onchange = (e) => {
    sampai = e.target.value;
    laporan();
  };

  $("#csv").onclick = () => {
    const sel = (v) =>
      `"${String(v)
        .replace(/^[=+\-@]/, "'$&")
        .replace(/"/g, '""')}"`;

    const a = document.createElement("a");

    a.href = URL.createObjectURL(
      new Blob(
        [
          "\ufeff" +
          [kepala, ...data]
            .map((r) => r.map(sel).join(","))
            .join("\n")
        ],
        { type: "text/csv" }
      )
    );

    a.download = "laporan.csv";
    a.click();

    URL.revokeObjectURL(a.href);
  };
}

/* ---------- TEMPLATE WA ---------- */

function halTemplate() {
  const t = ambilTemplate();

  $("#isi").innerHTML = `
    <form
      id="formT"
      class="max-w-2xl space-y-4 rounded-2xl bg-white p-5">

      <p class="text-sm text-slate-500">
        Variabel: {nama} {kode} {kendaraan}
        {tanggal} {total} {rekening}.
        Tersimpan di browser ini.
      </p>

      ${Object.keys(TEMPLATE_AWAL)
        .map((k) =>
          input([k, k.toUpperCase(), "area"], t[k])
        )
        .join("")}

      <button class="btn btn-gelap">
        Simpan
      </button>

    </form>
  `;

  $("#formT").onsubmit = (e) => {
    e.preventDefault();

    localStorage.setItem(
      "templateWA",
      JSON.stringify(
        Object.fromEntries(new FormData(e.target))
      )
    );

    toast("Template disimpan.");
  };
}

/* ---------- NAVIGASI ---------- */

document.addEventListener("click", async (e) => {
  const t = e.target.closest(
    "[data-menu],[data-lihat],[data-ubah],[data-hapus]"
  );

  if (!t) return;

  const d = t.dataset;

  if (d.menu) {
    halaman = d.menu;
    render();

  } else if (d.lihat) {
    lihat(d.lihat);

  } else if ("ubah" in d) {
    formCRUD(d.ubah);

  } else if (d.hapus !== undefined) {
    if (!confirm("Hapus data ini?")) return;

    try {
      await api(
        `${halaman}/${d.hapus}`,
        "DELETE"
      );

      await muat();
      toast("Dihapus.");

    } catch (err) {
      toast(err.message, true);
    }
  }
});

$("#segarkan").onclick = muat;

/* ---------- LOGIN ADMIN ---------- */

function masuk() {
  $("#login").classList.add("hidden");
  $("#app").classList.remove("hidden");
  $("#app").style.display = "";

  muat();
}

$("#formLogin").onsubmit = async (e) => {
  e.preventDefault();

  const form = e.currentTarget;

  const username = form.username.value.trim();
  const password = form.password.value;

  try {
    const response = await fetch(
      `${CONFIG.API}/login`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          username,
          password
        })
      }
    );

    const hasil = await response.json();

    if (!response.ok) {
      return toast(
        hasil.pesan || "Login gagal.",
        true
      );
    }

    sessionStorage.setItem("admin", "1");

    sessionStorage.setItem(
      "admin_data",
      JSON.stringify(hasil.data)
    );

    toast("Login berhasil.");
    masuk();

  } catch (error) {
    console.error("Login error:", error);

    toast(
      "Tidak dapat terhubung ke server.",
      true
    );
  }
};

/* ---------- LOGOUT ---------- */

$("#logout").addEventListener("click", () => {
  sessionStorage.removeItem("admin");
  sessionStorage.removeItem("admin_data");

  window.location.href = "index.html";
});

/* ---------- CEK SESI ---------- */

if (sessionStorage.getItem("admin") === "1") {
  masuk();
}
