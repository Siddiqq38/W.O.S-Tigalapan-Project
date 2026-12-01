/**
 * WOS Gudang (Inbound dan Outbound V2) - penyimpanan Google Sheets via Apps Script Web App
 * Tempel seluruh isi file ini di Apps Script milik spreadsheet "WOS Data Gudang".
 * Jalankan setup sekali, lalu Terapkan sebagai Aplikasi web (Saya / Siapa saja).
 */

// Kata sandi bersama antara WOS dan skrip ini. Boleh diganti, tetapi harus sama dengan yang dipakai di WOS.
const TOKEN = 'c0rssm2uBdoW2j4MDkPvKbkzeRKG';
const FOLDER_NAME = 'WOS-Gudang-Foto';          // folder Google Drive untuk foto unloading, GR, dan bukti outbound
const MAX_READ_ROWS = 12000;              // baris terakhir yang dibaca per permintaan

// Daftar tab dan judul kolom. Kolom pertama selalu "id" (kunci unik).
const TABS = {
  MASTER_VENDOR: ['id','kode','nama','pola_po','status','catatan','pks','email','alamat','telp','erp_nama'],
  MASTER_EKSPEDISI: ['id','nama','status','kontak','catatan'],
  MASTER_AREA: ['id','nama','status','catatan'],
  MASTER_HPP: ['id','vendor','status_hpp','catatan'],
  PO_INFO: ['id','vendor','total_koli','pekan','catatan','diperbarui'],
  UNLOADING_SESI: ['id','waktu_server','tanggal','ekspedisi','pic_kode','pic_nama','jam_mulai','jam_selesai','status','catatan'],
  UNLOADING_RESI: ['id','waktu_server','tanggal','sesi_id','resi','po','vendor','ekspedisi','koli_list','area_staging','pic_kode'],
  KOLI: ['id','waktu_server','tanggal','po','no_koli','resi','sesi_id','ekspedisi','status','keterangan','pic_kode','jam_wita','foto_id'],
  PO_DOK: ['id','vendor','sj_item','sj_koli','sj_qty','sj_waktu','sj_oleh','hpp_item','hpp_waktu','hpp_oleh','catatan'],
  SJ_ITEM: ['id','tanggal','po','no_koli','seq','item','qty','tipe','tgl_kirim','awb','eta','diunggah_oleh'],
  HPP_ITEM: ['id','tanggal','po','item','kategori','jenis','qty','cogs','diunggah_oleh'],
  GR_ASSIGN: ['id','tanggal','po','no_koli','operator','operator_nama','ditugaskan_oleh','task_id','status','mulai','selesai'],
  GR_COUNT: ['id','tanggal','po','no_koli','seq','item','qty_sj','qty_actual','selisih','status','keterangan','foto_id','operator','jam_wita'],
  PUTAWAY: ['id','tanggal','po','no_koli','seq','item','bin','qty','operator','jam_wita'],
  MASTER_BIN: ['id','zona','tipe_rak','no_rak','level','bin','status','catatan'],
  MASTER_MOKA: ['id','data','catatan'],
  MOKA_ENDING: ['id','item','kategori','ending','tanggal','file','oleh','waktu'],
  MASTER_SKU: ['id','item','kategori','brand','jenis','status','catatan','diubah','sku'],
  STOK_BIN: ['id','waktu_server','tanggal','jenis','bin','sku','item','qty_masuk','qty_keluar','referensi','pic_kode','catatan'],
  PICK_DOK: ['id','tanggal','kode','outlet','file','jumlah_item','total_qty','status','diunggah_oleh','waktu','ekspedisi','eta','tgl_soq','kode_outlet','alamat','metode','kategori'],
  PICK_KOLI: ['id','tanggal','dok','koli','picker','picker_nama','status','task_id','mulai','selesai','vp_oleh','vp_selesai','tfs_oleh','tfs_waktu','area','pack_oleh','pack_waktu','load_oleh','load_waktu','rcv_oleh','rcv_waktu','rcv_ket','rcv_nama'],
  PICK_GR: ['id','tanggal','dok','outlet','koli','item','soq','qty_dc','status','qty_gr','item_gr','ket','foto_id','oleh','jam','resolusi','resolusi_ket','resolusi_oleh','resolusi_jam'],
  DATA_ENTRY: ['id','tanggal','po','item','qty','oleh','jam'],
  PROJECT: ['id','tanggal','judul','kegiatan','kegiatan_nama','satuan','menit_per_satuan','target_qty','deadline','peserta','status','dibuat_oleh','catatan'],
  PROJECT_NORM: ['id','kegiatan','satuan','menit','catatan','status'],
  PROJECT_LOG: ['id','tanggal','project','operator','qty','menit','catatan','jam'],
  LC_TASK: ['id','tanggal','jenis','bin','operator','operator_nama','status','ronde','hasil','mulai','selesai','dibuat_oleh','putaran'],
  LC_COUNT: ['id','tanggal','task','bin','sku','item','ronde','qty_sistem','qty_hitung','selisih','oleh','jam'],
  ADJUSTMENT: ['id','tanggal','bin','sku','item','qty_sistem','qty_fisik','selisih','alasan','sumber','status','diminta_oleh','diminta_jam','disetujui_oleh','disetujui_jam','catatan'],
  PICK_ITEM: ['id','tanggal','dok','outlet','item','sku','kategori','soq','ket','koli','bin','qty','status','bin_actual','qty_actual','ket_pick','foto_id','picker','jam_pick','vp','vp_ket','vp_oleh','vp_jam'],
  LAYOUT: ['id','data','catatan'],
  KAS_KECIL: ['id','periode','jenis','tanggal','uraian','qty_req','satuan','on_hand','qty_apv','vendor','harga','total','status','pengaju','pic','disetujui_oleh','tgl_belanja','nota','catatan','waktu'],
  TRIP: ['id','tanggal','driver','driver_nama','kendaraan','rute','status','odo_awal','odo_akhir','waktu_mulai','waktu_selesai','catatan'],
  TRIP_TITIK: ['id','trip','tanggal','urut','titik','odo','waktu','jarak','menit','catatan'],
  BBM_LOG: ['id','tanggal','driver','driver_nama','odo','liter','harga','total','spbu','trip','catatan','waktu','foto_id'],
  // Data incoming dari ERP Tigalapan (ditulis oleh api/erp-resi.js lewat batch append; WOS hanya membaca). Satu baris = satu koli milik satu MRP dalam satu resi.
  // items = JSON [{n:nama item, q:qty, h:hpp per item, e:1 bila HPP estimasi, k:FG/REWORK, s:sku}]. Kode PO dihitung WOS dari vendor + nomor minggu MRP.
  ERP_INCOMING: ['id','waktu_server','tanggal','resi_group','resi','ekspedisi','vendor','mrp','no_koli','koli_erp','item','qty','hpp_per_item','hpp_total','hpp_estimasi'],
  PO_PECAH: ['id','waktu_server','tanggal','po_asal','po_baru','suffix','koli_list','resi','oleh'],
  // Riwayat PO permanen untuk PPIC (kolom tanggal = tanggal put away; sengaja tidak masuk daftar pembersihan data): detail per item per koli, dan ringkasan per PO
  RIWAYAT_PO: ['id','waktu_server','tanggal','po','item','qty','no_koli','no_resi','vendor','tgl_staging','tgl_counting','tgl_putaway','umur_staging_hari','status','bin','operator','qty_sj'],
  RIWAYAT_PO_RINGKAS: ['id','waktu_server','tanggal','po','vendor','jml_koli','jml_item','total_qty','resi','tgl_staging_awal','tgl_staging_akhir','tgl_putaway_awal','tgl_putaway_akhir','umur_rata_hari','status'],
  LOG: ['waktu','aksi','tab','id','pesan']
};



/* ============ PEMASANGAN (jalankan sekali) ============ */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    const isNew = !sh;
    if (isNew) sh = ss.insertSheet(name);
    const headers = TABS[name];
    // Tab yang sudah ada dan judulnya sudah benar dilewati: memformat ulang tab besar (ribuan baris) membuat setup kena batas waktu Google.
    if (!isNew) {
      const cur = sh.getRange(1, 1, 1, Math.max(headers.length, 1)).getValues()[0].map(String);
      if (cur.join('|') === headers.join('|')) return;
    }
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#b5532a').setFontColor('#ffffff');
    if (isNew) {
      sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');   // semua kolom teks agar tanggal tidak berubah format
      sh.setFrozenRows(1);
      sh.autoResizeColumns(1, headers.length);
    } else {
      sh.getRange(2, headers.length, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@');   // hanya kolom yang baru ditambahkan
    }
  });
  ['UNLOADING', 'STAGING_IN', 'GR', 'SOQ', 'ASSIGNMENT'].forEach(function (n) {   // tab lama yang sudah tidak dipakai
    const old = ss.getSheetByName(n);
    if (old && ss.getSheets().length > 1) ss.deleteSheet(old);
  });
  const first = ss.getSheets()[0];
  if (first && first.getName().indexOf('Sheet') === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  seedMaster_();
  folder_();
  log_('setup', '', '', 'Tab dan folder siap');
  notify_('Selesai. ' + Object.keys(TABS).length + ' tab dibuat dan folder "' + FOLDER_NAME + '" siap di Google Drive.');
}

/* ============ API ============ */
function doGet(e) {
  try {
    const p = e.parameter || {};
    if (p.token !== TOKEN) return json_({ ok: false, error: 'token salah' });
    if (p.action === 'ping') return json_({ ok: true, time: new Date().toISOString(), tabs: Object.keys(TABS) });
    if (p.action === 'ver') return json_({ ok: true, ver: ver_() });
    if (p.action === 'list') return json_({ ok: true, rows: list_(p.tab, p.from, p.to) });
    if (p.action === 'stok') return json_({ ok: true, rows: stok_() });
    if (p.action === 'multi') return json_({ ok: true, data: multi_(p.q) });
    return json_({ ok: false, error: 'aksi tidak dikenal' });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.token !== TOKEN) return json_({ ok: false, error: 'token salah' });
    // unggah foto/video hanya menyentuh Drive: lakukan di luar kunci supaya tidak menahan penulisan data orang lain
    if (body.action === 'photo') { const pr = photo_(body); bump_(); return json_(Object.assign({ ok: true }, pr)); }
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (body.action === 'batch') {
        const ops = body.ops || [];
        const simple = ops.every(function (o) { return o && (o.action === 'append' || o.action === 'delete'); });
        const results = simple ? batch_(ops) : ops.map(function (op) { return runOp_(op); });
        return json_({ ok: true, results: results });
      }
      return json_(Object.assign({ ok: true }, runOp_(body)));
    } finally { touch_((body.ops || [body]).map(function (o) { return o && o.tab; })); bump_(); lock.releaseLock(); }
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

/* Penanda versi data: naik setiap ada penulisan. Perangkat memeriksa penanda ini dulu (ringan) dan baru menarik data penuh bila berubah. */
function bump_() { try { CacheService.getScriptCache().put('WVER', Date.now() + '-' + Math.floor(Math.random() * 100000), 21600); } catch (e) {} }
function ver_() { try { return CacheService.getScriptCache().get('WVER') || ''; } catch (e) { return ''; } }

function runOp_(op) {
  if (op.action === 'append') return upsert_(op.tab, op.row);
  if (op.action === 'delete') return remove_(op.tab, op.id);
  if (op.action === 'photo') return photo_(op);
  if (op.action === 'purge') {
    if (!op.dry && op.konfirmasi !== 'HAPUS') throw new Error('konfirmasi HAPUS diperlukan');
    return purge_(op.tab, op.before, op.dry, op.semua === true);
  }
  throw new Error('aksi tidak dikenal: ' + op.action);
}

/* ============ Baca / tulis baris ============ */
function sheet_(tab) {
  if (!TABS[tab]) throw new Error('tab tidak dikenal: ' + tab);
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
  if (!sh) throw new Error('tab belum dibuat, jalankan setup: ' + tab);
  return sh;
}

/* ============ Cache baca ============
   Hasil baca disimpan sebentar per tab. Banyak perangkat yang meminta data sama hanya membaca Sheet satu kali.
   Setiap penulisan menaikkan versi tab itu, jadi data lama tidak pernah disajikan setelah ada perubahan lewat aplikasi.
   Ubahan manual langsung di Sheet terbaca paling lambat CACHE_DETIK kemudian. */
const CACHE_DETIK = 90, CACHE_POTONG = 30000, CACHE_MAKS_POTONG = 60;
function verBaru_() { return Date.now() + '-' + Math.floor(Math.random() * 100000); }
function tabVer_(c, tab) { let v = c.get('V_' + tab); if (!v) { v = verBaru_(); c.put('V_' + tab, v, 21600); } return v; }
function touch_(tabs) {
  try {
    SpreadsheetApp.flush();
    const o = {};
    tabs.forEach(function (t) { if (t) o['V_' + t] = verBaru_(); });
    if (Object.keys(o).length) CacheService.getScriptCache().putAll(o, 21600);
  } catch (e) {}
}
function cached_(tab, kunci, baca) {
  let c = null, k = '';
  try {
    c = CacheService.getScriptCache();
    k = 'D|' + tab + '|' + kunci + '|' + tabVer_(c, tab);
    const n = Number(c.get(k));
    if (n) {
      const ks = []; for (let i = 0; i < n; i++) ks.push(k + '|' + i);
      const got = c.getAll(ks);
      if (ks.every(function (x) { return got[x] !== undefined && got[x] !== null; })) return JSON.parse(ks.map(function (x) { return got[x]; }).join(''));
    }
  } catch (e) { c = null; }
  const val = baca();
  if (c) {
    try {
      const s = JSON.stringify(val), n = Math.ceil(s.length / CACHE_POTONG);
      if (n >= 1 && n <= CACHE_MAKS_POTONG) {
        const o = {}; for (let i = 0; i < n; i++) o[k + '|' + i] = s.substr(i * CACHE_POTONG, CACHE_POTONG);
        c.putAll(o, CACHE_DETIK); c.put(k, String(n), CACHE_DETIK);
      }
    } catch (e) {}
  }
  return val;
}

function list_(tab, from, to) {
  sheet_(tab);
  return cached_(tab, (from || '') + '|' + (to || ''), function () { return readRows_(tab, from, to); });
}

function readRows_(tab, from, to) {
  const sh = sheet_(tab), headers = TABS[tab], last = sh.getLastRow();
  if (last < 2) return [];
  const dateCol = headers.indexOf('tanggal');
  const out = [];
  const take = function (r) {
    if (dateCol >= 0 && (from || to)) {
      const d = r[dateCol];
      if ((from && d < from) || (to && d > to)) return;
    }
    const o = {};
    headers.forEach(function (h, i) { o[h] = r[i]; });
    if (o.id !== '') out.push(o);
  };
  if (dateCol < 0 || !from) {
    const start = Math.max(2, last - MAX_READ_ROWS + 1);
    sh.getRange(start, 1, last - start + 1, headers.length).getDisplayValues().forEach(take);
    return out;
  }
  // cari baris pertama yang tanggalnya >= "from" dengan satu kali baca kolom tanggal, lalu ambil blok itu sekaligus
  const start0 = Math.max(2, last - MAX_READ_ROWS + 1);
  const tgl = sh.getRange(start0, dateCol + 1, last - start0 + 1, 1).getDisplayValues();
  let i = 0;
  while (i < tgl.length && !(tgl[i][0] && tgl[i][0] >= from)) i++;
  if (i < tgl.length) sh.getRange(start0 + i, 1, tgl.length - i, headers.length).getDisplayValues().forEach(take);
  return out;
}

/* Banyak tab sekaligus: q = "TAB:dari:sampai,TAB:dari:sampai" -> { "TAB|dari|sampai": [baris] } */
function multi_(q) {
  const res = {};
  String(q || '').split(',').forEach(function (part) {
    const p = part.split(':');
    if (!p[0] || !TABS[p[0]]) return;
    res[p[0] + '|' + (p[1] || '') + '|' + (p[2] || '')] = list_(p[0], p[1] || '', p[2] || '');
  });
  return res;
}

/* Batch cepat: kolom id dibaca sekali per tab, baris baru ditulis sekaligus dan sel dipaksa berformat teks
   (jauh lebih cepat daripada upsert satu per satu, dan mencegah tanggal berubah menjadi tipe Date). */
function batch_(ops) {
  const results = new Array(ops.length), byTab = {};
  ops.forEach(function (op, i) { (byTab[op.tab] = byTab[op.tab] || []).push(i); });
  Object.keys(byTab).forEach(function (tab) {
    const sh = sheet_(tab), headers = TABS[tab], H = headers.length, hasWs = headers.indexOf('waktu_server') >= 0;
    const last = sh.getLastRow(), idx = {};
    if (last >= 2) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r, i) { if (r[0] !== '') idx[String(r[0])] = i + 2; });
    const fresh = [], freshId = {}, dels = [];
    byTab[tab].forEach(function (i) {
      const op = ops[i];
      if (op.action === 'append') {
        const row = op.row;
        if (!row) throw new Error('baris kosong');
        if (hasWs && !row.waktu_server) row.waktu_server = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss');
        const v = headers.map(function (h) { return row[h] === undefined || row[h] === null ? '' : String(row[h]); }), id = v[0];
        if (id && freshId[id] !== undefined) { fresh[freshId[id]] = v; results[i] = { saved: id, updated: true }; }
        else if (id && idx[id]) { sh.getRange(idx[id], 1, 1, H).setValues([v]); results[i] = { saved: id, updated: true }; }
        else { if (id) freshId[id] = fresh.length; fresh.push(v); results[i] = { saved: id, updated: false }; }
      } else {
        const id = String(op.id);
        if (freshId[id] !== undefined) { fresh[freshId[id]] = null; delete freshId[id]; results[i] = { removed: true }; }
        else if (idx[id]) { dels.push(idx[id]); delete idx[id]; results[i] = { removed: true }; }
        else results[i] = { removed: false };
      }
    });
    const rows = fresh.filter(function (r) { return r; });
    if (rows.length) {
      const need = last + rows.length - sh.getMaxRows();
      if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
      const rng = sh.getRange(last + 1, 1, rows.length, H);
      rng.setNumberFormat('@');
      rng.setValues(rows);
    }
    dels.sort(function (a, b) { return b - a; }).forEach(function (pos) {
      try { sh.deleteRow(pos); } catch (e) { sh.getRange(pos, 1, 1, sh.getMaxColumns()).clearContent(); }
    });
  });
  return results;
}

function upsert_(tab, row) {
  const sh = sheet_(tab), headers = TABS[tab];
  if (!row) throw new Error('baris kosong');
  if (headers.indexOf('waktu_server') >= 0 && !row.waktu_server) row.waktu_server = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss');
  const values = headers.map(function (h) { return row[h] === undefined || row[h] === null ? '' : String(row[h]); });
  const id = values[0];
  if (id) {
    const last = sh.getLastRow();
    if (last >= 2) {
      const ids = sh.getRange(2, 1, last - 1, 1).getValues();
      for (let i = ids.length - 1; i >= 0; i--) {
        if (String(ids[i][0]) === id) {
          sh.getRange(i + 2, 1, 1, headers.length).setValues([values]);
          afterWrite_(tab, row);
          return { saved: id, updated: true };
        }
      }
    }
  }
  sh.appendRow(values);
  afterWrite_(tab, row);
  return { saved: id, updated: false };
}

function remove_(tab, id) {
  const sh = sheet_(tab), last = sh.getLastRow();
  if (last < 2) return { removed: false };
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === String(id)) {
      // Google tidak mengizinkan menghapus SEMUA baris non-beku; bila ini baris data terakhir, kosongkan isinya saja
      try { sh.deleteRow(i + 2); } catch (e) { sh.getRange(i + 2, 1, 1, sh.getMaxColumns()).clearContent(); }
      return { removed: true };
    }
  }
  return { removed: false };
}

const PURGEABLE = {
  UNLOADING_SESI: { date: 'tanggal' }, UNLOADING_RESI: { date: 'tanggal' }, KOLI: { date: 'tanggal' },
  PO_INFO: { date: 'diperbarui' }, PO_DOK: { date: 'sj_waktu' }, SJ_ITEM: { date: 'tanggal' }, HPP_ITEM: { date: 'tanggal' },
  GR_ASSIGN: { date: 'tanggal' }, GR_COUNT: { date: 'tanggal' }, PUTAWAY: { date: 'tanggal' }, DATA_ENTRY: { date: 'tanggal' },
  STOK_BIN: { date: 'tanggal', keepCol: 'jenis', keepVal: ['SALDO AWAL'] },
  PICK_DOK: { date: 'tanggal' }, PICK_KOLI: { date: 'tanggal' }, PICK_ITEM: { date: 'tanggal' }, PICK_GR: { date: 'tanggal' },
  LC_TASK: { date: 'tanggal' }, LC_COUNT: { date: 'tanggal' }, ADJUSTMENT: { date: 'tanggal' },
  PROJECT: { date: 'tanggal' }, PROJECT_LOG: { date: 'tanggal' },
  KAS_KECIL: { date: 'tanggal' }, TRIP: { date: 'tanggal' }, TRIP_TITIK: { date: 'tanggal' }, BBM_LOG: { date: 'tanggal' }
};

/* ============ Pembersihan data simulasi (dipanggil panel Pembersihan Data WOS, khusus SPV) ============
   Hanya tab di PURGEABLE yang boleh dibersihkan, dan hanya baris dengan tanggal SEBELUM tanggal batas.
   Tab master (karyawan, vendor, bin, norm, dll) tidak ada di daftar ini sehingga tidak bisa terhapus. */
function purge_(tab, before, dry, semua) {   // semua = true: baris yang biasanya dilindungi (SALDO AWAL) ikut dihapus
  const cfg = PURGEABLE[tab];
  if (!cfg) throw new Error('tab tidak boleh dibersihkan: ' + tab);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(before || ''))) throw new Error('tanggal batas tidak valid');
  const sh = sheet_(tab), headers = TABS[tab], last = sh.getLastRow();
  if (last < 2) return { total: 0, hapus: 0, sisa: 0, dry: !!dry };
  const dc = headers.indexOf(cfg.date), kc = cfg.keepCol ? headers.indexOf(cfg.keepCol) : -1;
  if (dc < 0) throw new Error('kolom tanggal tidak ada: ' + tab);
  const range = sh.getRange(2, 1, last - 1, headers.length), vals = range.getValues();
  const keep = []; let del = 0;
  vals.forEach(function (r) {
    if (String(r[0]) === '') return;
    // sel tanggal yang terbaca Google sebagai tanggal (bukan teks) diubah ke yyyy-MM-dd agar ikut terhitung
    const d = r[dc] instanceof Date ? Utilities.formatDate(r[dc], 'Asia/Makassar', 'yyyy-MM-dd') : String(r[dc] || '').slice(0, 10);
    const prot = !semua && kc >= 0 && (cfg.keepVal || []).indexOf(String(r[kc])) >= 0;
    if (d && d < before && !prot) del++; else keep.push(r);
  });
  if (!dry && del) {
    range.clearContent();
    if (keep.length) sh.getRange(2, 1, keep.length, headers.length).setValues(keep);
  }
  return { total: vals.length, hapus: del, sisa: keep.length, dry: !!dry };
}

/* ============ Foto / bukti ke Google Drive ============ */
function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function photo_(op) {
  if (!op.data) throw new Error('data foto kosong');
  const bytes = Utilities.base64Decode(op.data);
  const blob = Utilities.newBlob(bytes, op.mime || 'image/jpeg', op.name || ('foto-' + Date.now() + '.jpg'));
  const file = folderFor_(op.kategori, op.date).createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { file_id: file.getId(), url: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w600' };
}

/* Susunan folder: WOS-Foto / Kategori (Presensi, 5R, Pengajuan) / yyyy-MM / Pekan NN (tgl-tgl Bln) / yyyy-MM-dd */
const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
function sub_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function weekLabel_(d) {
  const y = +d.slice(0, 4), m = +d.slice(5, 7), day = +d.slice(8, 10);
  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  const mon = new Date(Date.UTC(y, m - 1, day - ((dow + 6) % 7)));
  const sun = new Date(mon.getTime() + 6 * 864e5);
  const th = new Date(mon.getTime() + 3 * 864e5);
  const jan4 = new Date(Date.UTC(th.getUTCFullYear(), 0, 4));
  const wk = 1 + Math.round(((th - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  const p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  const a = p2(mon.getUTCDate()) + (mon.getUTCMonth() !== sun.getUTCMonth() ? ' ' + BULAN[mon.getUTCMonth()] : '');
  return 'Pekan ' + p2(wk) + ' (' + a + '-' + p2(sun.getUTCDate()) + ' ' + BULAN[sun.getUTCMonth()] + ')';
}
const _folderCache = {};
const KAT_MAP = { 'Receiving': 'Inbound/Receiving - Bukti Koli', 'GR': 'Inbound/GR - Temuan Counting', 'PICK': 'Outbound/Picking - Temuan', 'GROUTLET': 'Outbound/GR Outlet - Miss Picking' };
function katPath_(kategori) {
  const k = String(kategori || 'Lainnya').trim();
  if (KAT_MAP[k]) return KAT_MAP[k];
  return k.split('/').map(function (p) { return p.trim().replace(/[\\:*?"<>|]/g, '-'); }).filter(String).join('/') || 'Lainnya';
}
function folderFor_(kategori, date) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
  const path = katPath_(kategori), key = path + '|' + d;
  if (_folderCache[key]) return _folderCache[key];
  let f = folder_();
  path.split('/').concat([d.slice(0, 7), weekLabel_(d), d]).forEach(function (n) { f = sub_(f, n); });
  _folderCache[key] = f;
  return f;
}

/* Pindahkan folder kategori lama (Receiving, GR, PICK, GROUTLET) ke susunan baru Inbound/Outbound. Jalankan manual sekali bila ada file lama. */
function rapikanKategoriLama() {
  const root = folder_();let n = 0;
  Object.keys(KAT_MAP).forEach(function (old) {
    const it = root.getFoldersByName(old);if (!it.hasNext()) return;
    const src = it.next(), parts = KAT_MAP[old].split('/'), leaf = parts.pop();let p = root;parts.forEach(function (x) { p = sub_(p, x); });
    if (p.getFoldersByName(leaf).hasNext()) return;
    src.setName(leaf);src.moveTo(p);n++;
  });
  notify_('Folder kategori lama dipindahkan: ' + n);
}

/* Jalankan manual untuk merapikan file lama di folder WOS-Foto.
   Aman dijalankan berulang: memproses sebagian per jalan (batas waktu ~4 menit), lanjutkan sampai sisa 0. */
function rapikanFolder() {
  const start = Date.now(), MAX_MS = 240000, MAX_FILES = 60;
  const root = folder_(), it = root.getFiles();
  let moved = 0, skipped = 0, left = 0;
  while (it.hasNext()) {
    const f = it.next(), name = f.getName();
    if (/^TEST/i.test(name)) { skipped++; continue; }
    if (moved >= MAX_FILES || Date.now() - start > MAX_MS) { left++; continue; }
    const m = /(\d{4}-\d{2}-\d{2})/.exec(name);
    const date = m ? m[1] : Utilities.formatDate(f.getDateCreated(), 'Asia/Makassar', 'yyyy-MM-dd');
    const kat = /^5R-/.test(name) ? '5R' : (/^P[0-9a-z]+\.jpg$/.test(name) ? 'Pengajuan' : 'Presensi');
    f.moveTo(folderFor_(kat, date));
    moved++;
  }
  notify_('Dirapikan: ' + moved + ' file. Sisa: ' + left + (left ? ' (jalankan rapikanFolder lagi sampai sisa 0)' : ' (selesai)') + '. Dilewati (TEST): ' + skipped + '.');
}

/* ============ Bantu ============ */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function log_(aksi, tab, id, pesan) {
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('LOG');
    if (sh) sh.appendRow([Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), aksi, tab, id, pesan]);
  } catch (e) {}
}

/* Tampilkan pesan: dialog bila spreadsheet terbuka, jika tidak ditulis ke Execution log */
function notify_(msg) {
  Logger.log(msg);
  try { SpreadsheetApp.getActiveSpreadsheet().toast(String(msg), "WOS", 8); } catch (e) {}
}

/* ============ Data awal master (hanya diisi bila masih kosong) ============ */
function afterWrite_(tab, row) { /* tidak ada aturan otomatis di sisi server untuk saat ini */ }

function seedMaster_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sv = ss.getSheetByName('MASTER_VENDOR');
  if (sv && sv.getLastRow() < 2) {
    const A = 'Aktif', T = 'Tidak aktif', cek = 'Status perlu dicek';
    [
      ['INDRA-01', '1', 'INDRA-01', '', T, ''], ['INDRA-02', '1', 'INDRA-02', '', T, ''], ['INDRA-03', '1', 'INDRA-03', '', T, ''],
      ['YOGI-01', '2', 'YOGI-01', '02-GI-01', A, 'Konveksi 1'], ['YOGI-02', '2', 'YOGI-02', '02-GI-02', A, 'Konveksi 2'],
      ['YOGA', '3', 'YOGA', '', T, ''], ['BAYU', '4', 'BAYU', 'BY', A, ''],
      ['KONVEKSI MKS', '00', 'KONVEKSI MKS', '', A, cek], ['CECEP', '5', 'CECEP', '', A, cek], ['KOKO', '6', 'KOKO', '', A, cek],
      ['TEDI', '7', 'TEDI', '', A, cek], ['YADI', '8', 'YADI', '', A, cek], ['DEDI', '9', 'DEDI', '', A, cek],
      ['ELANG', '10', 'ELANG', '', A, cek], ['AWAL', '11', 'AWAL', '', A, cek], ['DIDI', '12', 'DIDI', '', A, cek],
      ['CUSTOM PROJECT', '13', 'CUSTOM PROJECT', '', A, cek], ['ARTA', '14', 'ARTA', '', A, cek], ['MALIBU', '15', 'MALIBU', '', A, cek]
    ].forEach(function (r) { sv.appendRow(r); });
  }
  const se = ss.getSheetByName('MASTER_EKSPEDISI');
  if (se && se.getLastRow() < 2) {
    se.appendRow(['WUS', 'WUS', 'Aktif', '', '']);
    se.appendRow(['CAS', 'CAS', 'Aktif', '', '']);
  }
}

/* Saldo stok per bin dan SKU = jumlah mutasi masuk dikurangi keluar (membaca seluruh riwayat STOK_BIN) */
function stok_() { return cached_('STOK_BIN', 'saldo', stokHitung_); }
function stokHitung_() {
  const sh = sheet_('STOK_BIN'), H = TABS.STOK_BIN, last = sh.getLastRow();
  if (last < 2) return [];
  const v = sh.getRange(2, 1, last - 1, H.length).getValues();
  const iB = H.indexOf('bin'), iS = H.indexOf('sku'), iI = H.indexOf('item'), iM = H.indexOf('qty_masuk'), iK = H.indexOf('qty_keluar'), iW = H.indexOf('waktu_server'), iT = H.indexOf('tanggal'), iJ = H.indexOf('jenis'), iP = H.indexOf('pic_kode');
  const m = {};
  v.forEach(function (r) {
    const bin = String(r[iB] || '').trim(), sku = String(r[iS] || '').trim();
    if (!bin && !sku) return;
    const k = bin + '|' + sku;
    const o = m[k] || (m[k] = { bin: bin, sku: sku, item: '', masuk: 0, keluar: 0, awal: '', akhir: '', oleh: '', jenis_akhir: '' });
    if (!o.item && r[iI]) o.item = String(r[iI]);
    o.masuk += Number(r[iM]) || 0;
    const wk = String(r[iW] || r[iT] || '');
    if ((Number(r[iM]) || 0) > 0 && wk && (!o.awal || wk < o.awal)) o.awal = wk;
    if ((Number(r[iM]) || 0) > 0 && wk && (!o.akhir || wk > o.akhir)) { o.akhir = wk; o.oleh = String(r[iP] || ''); o.jenis_akhir = String(r[iJ] || ''); }   // waktu masuk paling awal (dasar FIFO)
    o.keluar += Number(r[iK]) || 0;
  });
  return Object.keys(m).map(function (k) { const o = m[k]; o.saldo = o.masuk - o.keluar; return o; });
}

// ===== Pemeriksaan dan perapian tab (AMAN: tidak pernah menghapus tab yang berisi data) =====
// Tab milik spreadsheet gudang sudah dikenal lewat TABS. Daftar berikut adalah tab milik spreadsheet operasional
// yang kadang ikut terbuat di sini akibat skrip tertukar saat setup.
const TAB_SALAH_SHEET = ['ATTENDANCE', 'ROLE_HARIAN', 'DRM', 'KOMPENSASI_OUT', 'KARYAWAN_STATUS', 'SPL', 'EVALUASI', 'PENGAJUAN', 'LAPORAN_5R', 'TASK'];
const TAB_KOSONG_BAWAAN = ['Sheet1', 'Lembar1', 'Sheet 1'];

/* Langkah 1 (aman, hanya membaca): lihat semua tab, jumlah baris datanya, dan statusnya. Lihat hasil di Execution log (Lihat > Log eksekusi). */
function periksaTab() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), own = Object.keys(TABS), out = [];
  ss.getSheets().forEach(function (sh) {
    const n = sh.getName(), rows = Math.max(0, sh.getLastRow() - 1);
    let st = 'tidak dikenal (dibiarkan)';
    if (own.indexOf(n) >= 0) st = 'OK, milik spreadsheet ini';
    else if (TAB_SALAH_SHEET.indexOf(n) >= 0) st = rows === 0 ? 'SALAH SHEET dan kosong (aman dihapus oleh rapikanTab)' : 'SALAH SHEET dan BERISI DATA (tidak dihapus, pindahkan manual)';
    else if (TAB_KOSONG_BAWAAN.indexOf(n) >= 0) st = rows === 0 ? 'tab bawaan kosong (aman dihapus oleh rapikanTab)' : 'tab bawaan berisi data (dibiarkan)';
    out.push(n + ' | ' + rows + ' baris data | ' + st);
  });
  own.forEach(function (n) { if (!ss.getSheetByName(n)) out.push(n + ' | TIDAK ADA | jalankan setup untuk membuatnya'); });
  Logger.log('\n' + out.join('\n'));
  notify_('Pemeriksaan tab selesai. Lihat Execution log.');
  return out;
}

/* Langkah 2: hapus HANYA tab milik spreadsheet lain atau tab bawaan yang KOSONG (baris data = 0). Tab berisi data tidak pernah disentuh. */
function rapikanTab() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), own = Object.keys(TABS), del = [], keep = [], gagal = [];
  // Daftar nama dikumpulkan dulu, lalu dihapus satu per satu (tiap penghapusan dicoba terpisah supaya satu kegagalan tidak membatalkan yang lain).
  const names = ss.getSheets().map(function (sh) { return sh.getName(); });
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    if (own.indexOf(n) >= 0 || n === 'LOG') continue;
    if (TAB_SALAH_SHEET.indexOf(n) < 0 && TAB_KOSONG_BAWAAN.indexOf(n) < 0) continue;
    try {
      const sh = ss.getSheetByName(n);
      if (!sh) continue;
      if (sh.getLastRow() > 1) { keep.push(n + ' (' + (sh.getLastRow() - 1) + ' baris data)'); continue; }
      if (ss.getSheets().length <= 1) continue;
      ss.deleteSheet(sh);
      del.push(n);
      SpreadsheetApp.flush();
      Utilities.sleep(400);
    } catch (e) { gagal.push(n + ': ' + e); }
  }
  Logger.log('Dihapus (kosong): ' + (del.join(', ') || '-') + '\nDipertahankan karena berisi data: ' + (keep.join(', ') || '-') + '\nGagal dihapus (jalankan lagi): ' + (gagal.join(' | ') || '-'));
  notify_('Dihapus ' + del.length + ' tab kosong. Berisi data (dipertahankan): ' + keep.length + '. Gagal: ' + gagal.length);
}
