import express from 'express';
import dotenv from 'dotenv';
import { pasienPool, dokterPool, adminPool } from '../config/db.js';

dotenv.config();

const app = express();
app.use(express.json());

// ---------------------------------------------------------------------
// HELPER
// ---------------------------------------------------------------------

function normalizeGender(g) {
  if (!g) return null;
  const s = String(g).toLowerCase().trim();
  if (['l', 'laki', 'laki-laki', 'pria', 'male', 'm'].includes(s)) return 'Laki-laki';
  if (['p', 'perempuan', 'wanita', 'female', 'f'].includes(s)) return 'Perempuan';
  return g; // biarkan SP yang menolak kalau tidak valid
}

function unwrapCallResult(result) {
  // mysql2 + CALL biasanya: [ [rows], extraMeta ]
  if (!Array.isArray(result)) return result;
  if (Array.isArray(result[0])) return result[0];
  return result;
}

function handleDbError(res, error, defaultMessage = 'Internal server error') {
  console.error(defaultMessage, error);

  // Error dari SIGNAL SQLSTATE '45000'
  if (error && error.sqlState === '45000') {
    return res.status(400).json({
      error: error.sqlMessage || defaultMessage,
    });
  }

  return res.status(500).json({ error: defaultMessage });
}

// ---------------------------------------------------------------------
// ROOT
// ---------------------------------------------------------------------

app.get('/', (_req, res) => {
  return res.json({
    message: 'Hello World',
    subject: 'Database Management System',
    description: 'Belajar API buat database klinik sederhana',
  });
});

// ---------------------------------------------------------------------
// PASIEN  (pakai pasienPool untuk operasi yang memang peran pasien)
// ---------------------------------------------------------------------

// Tambah pasien -> admin/petugas (pakai adminPool)
app.post('/api/admin/pasien', async (req, res) => {
  const { nama, gender, tanggal_lahir, nomor_telepon, email, alamat } = req.body;
  const g = normalizeGender(gender);

  try {
    await adminPool.query(
      'CALL TambahPasien(?, ?, ?, ?, ?, ?)',
      [nama, g, tanggal_lahir, nomor_telepon, email, alamat],
    );

    return res.status(201).json({
      message: 'Pasien berhasil ditambahkan',
      data: { nama, gender: g, tanggal_lahir, nomor_telepon, email, alamat },
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menambah pasien');
  }
});

// List semua pasien -> admin
app.get('/api/datapasien', async (_req, res) => {
  try {
    const [rows] = await adminPool.query('SELECT * FROM View_Data_Pasien');
    return res.status(200).json({
      message: 'Data pasien retrieved successfully',
      data: rows,
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data pasien');
  }
});

// Get satu pasien by id -> admin/dokter
app.get('/api/pasien/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [result] = await adminPool.query('CALL GetPasienById(?)', [id]);
    const rows = unwrapCallResult(result);
    return res.json({ data: rows[0] || null });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data pasien');
  }
});

// Total tagihan pasien berdasarkan nama -> pasien
app.get('/api/pasien/tagihan/total', async (req, res) => {
  const nama_pasien = req.query.nama;
  try {
    const [result] = await pasienPool.query('CALL LihatTotalTagihanPasien(?)', [nama_pasien]);
    const rows = unwrapCallResult(result);
    const row = rows[0];

    return res.json({
      nama_pasien: row?.nama_pasien,
      total_tagihan: Number(row?.total_tagihan ?? 0),
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil total tagihan pasien');
  }
});

// Hapus pasien + seluruh data terkait -> admin
app.delete('/api/pasien/:id', async (req, res) => {
  const id = req.params.id;
  try {
    await adminPool.query('CALL HapusPasien(?)', [id]);
    return res.json({
      message: 'Pasien dan seluruh riwayatnya berhasil dihapus',
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menghapus pasien');
  }
});

// Riwayat resep pasien -> pasien
app.get('/api/pasien/:id/resep', async (req, res) => {
  const id = req.params.id;
  try {
    const [result] = await pasienPool.query('CALL LihatRiwayatPasien(?)', [id]);
    const rows = unwrapCallResult(result);
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil riwayat resep pasien');
  }
});

// ---------------------------------------------------------------------
// DOKTER
// ---------------------------------------------------------------------

// Tambah dokter -> admin
app.post('/api/dokter', async (req, res) => {
  const { nama, gender } = req.body;
  const g = normalizeGender(gender);

  try {
    await adminPool.query('CALL TambahDokter(?, ?)', [nama, g]);
    return res.status(201).json({
      message: 'Dokter berhasil ditambahkan',
      data: { nama, gender: g },
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menambah dokter');
  }
});

// List dokter -> admin
app.get('/api/datadokter', async (_req, res) => {
  try {
    const [rows] = await adminPool.query('SELECT * FROM View_Data_Dokter');
    return res.status(200).json({
      message: 'Data dokter retrieved successfully',
      data: rows,
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data dokter');
  }
});

// Get satu dokter by id -> dokter / admin
app.get('/api/dokter/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [result] = await dokterPool.query('CALL GetDokterById(?)', [id]);
    const rows = unwrapCallResult(result);
    return res.json({ data: rows[0] || null });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data dokter');
  }
});

// Hapus dokter -> admin
app.delete('/api/dokter/:id', async (req, res) => {
  const id = req.params.id;
  try {
    await adminPool.query('DELETE FROM Dokter WHERE id = ?', [id]);
    return res.json({ message: 'Dokter berhasil dihapus' });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menghapus dokter');
  }
});

// ---------------------------------------------------------------------
// JANJI TEMU
// ---------------------------------------------------------------------

// Buat janji temu -> pasien
app.post('/api/janjitemu', async (req, res) => {
  const { id_pasien, id_dokter, tanggal_temu, alasan } = req.body;
  try {
    await pasienPool.query('CALL BuatJanjiTemu(?, ?, ?, ?)', [
      id_pasien,
      id_dokter,
      tanggal_temu,
      alasan,
    ]);

    return res.status(201).json({
      message: 'Janji temu berhasil dibuat',
      data: { id_pasien, id_dokter, tanggal_temu, alasan },
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal membuat janji temu');
  }
});

// List semua janji temu -> admin
app.get('/api/janjitemu', async (_req, res) => {
  try {
    const [result] = await adminPool.query('CALL LihatDaftarJanjiTemu()');
    const rows = unwrapCallResult(result);
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil daftar janji temu');
  }
});

// Get janji temu by id -> admin
app.get('/api/janjitemu/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [result] = await adminPool.query('CALL GetJanjiTemuById(?)', [id]);
    const rows = unwrapCallResult(result);
    return res.json({ data: rows[0] || null });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data janji temu');
  }
});

// List janji temu per pasien -> pasien
app.get('/api/pasien/:id/janjitemu', async (req, res) => {
  const id = req.params.id;
  try {
    const [rows] = await pasienPool.query(
      'SELECT * FROM View_Jadwal_Janji_Temu WHERE id_pasien = ? ORDER BY tanggal_temu DESC',
      [id],
    );
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil janji temu pasien');
  }
});

// List janji temu per dokter -> dokter
app.get('/api/dokter/:id/janjitemu', async (req, res) => {
  const id = req.params.id;
  try {
    const [rows] = await dokterPool.query(
      'SELECT * FROM View_Jadwal_Janji_Temu WHERE id_dokter = ? ORDER BY tanggal_temu DESC',
      [id],
    );
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil janji temu dokter');
  }
});

// ---------------------------------------------------------------------
// CATATAN JANJI TEMU (dokter)
// ---------------------------------------------------------------------

app.post('/api/janjitemu/:id/catatan', async (req, res) => {
  const id_janji = req.params.id;
  const { id_dokter, notes } = req.body;

  try {
    await dokterPool.query('CALL TambahCatatanJanjiTemu(?, ?, ?)', [
      id_janji,
      id_dokter,
      notes,
    ]);

    return res.status(201).json({
      message: 'Catatan janji temu berhasil ditambahkan',
      data: { id_janji_temu: id_janji, id_dokter, notes },
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menambah catatan janji temu');
  }
});

app.get('/api/janjitemu/:id/catatan', async (req, res) => {
  const id_janji = req.params.id;
  try {
    const [result] = await dokterPool.query('CALL LihatCatatanJanjiTemu(?)', [id_janji]);
    const rows = unwrapCallResult(result);
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil catatan janji temu');
  }
});

// ---------------------------------------------------------------------
// RESEP OBAT (dokter)
// ---------------------------------------------------------------------

app.post('/api/janjitemu/:id/resep', async (req, res) => {
  const id_janji = req.params.id;
  const { id_dokter, nama_obat, dosis, frekuensi, jumlah } = req.body;

  try {
    await dokterPool.query('CALL TambahResepObat(?, ?, ?, ?, ?, ?)', [
      id_janji,
      id_dokter,
      nama_obat,
      dosis,
      frekuensi,
      jumlah,
    ]);

    return res.status(201).json({
      message: 'Resep obat berhasil ditambahkan',
      data: {
        id_janji_temu: id_janji,
        id_dokter,
        nama_obat,
        dosis,
        frekuensi,
        jumlah,
      },
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menambah resep obat');
  }
});

app.get('/api/janjitemu/:id/resep/list', async (req, res) => {
  const id_janji = req.params.id;
  try {
    const [rows] = await dokterPool.query(
      'SELECT * FROM Resep_Obat WHERE id_janji_temu = ? ORDER BY tanggal_dibuat DESC',
      [id_janji],
    );
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil resep untuk janji temu');
  }
});

// ---------------------------------------------------------------------
// OBAT (admin)
// ---------------------------------------------------------------------

app.post('/api/obat', async (req, res) => {
  const { nama_obat, satuan, harga, stok } = req.body;
  try {
    await adminPool.query('CALL TambahObat(?, ?, ?, ?)', [
      nama_obat,
      satuan,
      harga,
      stok,
    ]);

    return res.status(201).json({
      message: 'Obat berhasil ditambahkan',
      data: { nama_obat, satuan, harga, stok },
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menambah obat');
  }
});

app.get('/api/obat', async (_req, res) => {
  try {
    const [result] = await adminPool.query('CALL LihatDataObat()');
    const rows = unwrapCallResult(result);
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data obat');
  }
});

app.get('/api/obat/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [result] = await adminPool.query('CALL GetObatById(?)', [id]);
    const rows = unwrapCallResult(result);
    return res.json({ data: rows[0] || null });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data obat');
  }
});

app.delete('/api/obat/:id', async (req, res) => {
  const id = req.params.id;
  try {
    await adminPool.query('CALL HapusObat(?)', [id]);
    return res.json({ message: 'Obat berhasil dihapus' });
  } catch (error) {
    return handleDbError(res, error, 'Gagal menghapus obat');
  }
});

// ---------------------------------------------------------------------
// TAGIHAN
// ---------------------------------------------------------------------

// Detail satu tagihan -> admin
app.get('/api/tagihan/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const [rows] = await adminPool.query('SELECT * FROM Tagihan_Pasien WHERE id = ?', [id]);
    return res.json({ data: rows[0] || null });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil data tagihan');
  }
});

// List tagihan per pasien -> admin
app.get('/api/pasien/:id/tagihan', async (req, res) => {
  const id = req.params.id;
  try {
    const [rows] = await adminPool.query(
      `SELECT tp.*
       FROM Tagihan_Pasien tp
       JOIN Janji_Temu jt ON tp.id_janji_temu = jt.id
       WHERE jt.id_pasien = ?
       ORDER BY tp.tanggal_dibuat DESC`,
      [id],
    );
    return res.json({ data: rows });
  } catch (error) {
    return handleDbError(res, error, 'Gagal mengambil tagihan pasien');
  }
});

// Proses pembayaran tagihan -> pasien
app.post('/api/tagihan/:id/bayar', async (req, res) => {
  const id = req.params.id;
  const { metode } = req.body; // 'Tunai' | 'Kartu Kredit' | 'Transfer Bank'

  try {
    await pasienPool.query('CALL ProsesPembayaran(?, ?)', [id, metode]);
    return res.json({
      message: 'Pembayaran berhasil diproses',
      data: { id_tagihan: id, metode },
    });
  } catch (error) {
    return handleDbError(res, error, 'Gagal memproses pembayaran');
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log('Server is running on http://localhost:' + PORT);
});
