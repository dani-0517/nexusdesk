require('dotenv').config();
const express = require('express');
const mysql   = require('mysql2/promise');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

const pool = mysql.createPool({
  host:     process.env.DB_HOST,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

(async () => {
  try {
    const conn = await pool.getConnection();
    console.log('✅ Conexión a MySQL establecida correctamente.');
    conn.release();
  } catch (err) {
    console.error('❌ Error al conectar con MySQL:', err.message);
    process.exit(1);
  }
})();

app.get('/api/clientes', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM clientes ORDER BY fecha_registro DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/clientes', async (req, res) => {
  const { nombre, empresa, email, telefono, plan } = req.body;
  if (!nombre || !empresa || !email) {
    return res.status(400).json({ error: 'Nombre, empresa y email son obligatorios.' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO clientes (nombre, empresa, email, telefono, plan) VALUES (?, ?, ?, ?, ?)',
      [nombre, empresa, email, telefono || null, plan || 'Basico']
    );
    res.status(201).json({ id: result.insertId, mensaje: 'Cliente registrado correctamente.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya existe un cliente con ese correo.' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/clientes/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM clientes WHERE id = ?', [req.params.id]);
    res.json({ mensaje: 'Cliente eliminado.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tickets', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT t.*, c.nombre AS cliente_nombre, c.empresa
      FROM tickets t
      JOIN clientes c ON t.cliente_id = c.id
      ORDER BY t.fecha_creacion DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tickets', async (req, res) => {
  const { cliente_id, titulo, descripcion, prioridad } = req.body;
  if (!cliente_id || !titulo || !descripcion) {
    return res.status(400).json({ error: 'Cliente, título y descripción son obligatorios.' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO tickets (cliente_id, titulo, descripcion, prioridad) VALUES (?, ?, ?, ?)',
      [cliente_id, titulo, descripcion, prioridad || 'Media']
    );
    res.status(201).json({ id: result.insertId, mensaje: 'Ticket creado correctamente.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/tickets/:id/estado', async (req, res) => {
  const { estado } = req.body;
  try {
    await pool.query('UPDATE tickets SET estado = ? WHERE id = ?', [estado, req.params.id]);
    res.json({ mensaje: 'Estado actualizado.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tickets/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM tickets WHERE id = ?', [req.params.id]);
    res.json({ mensaje: 'Ticket eliminado.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/activos', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT a.*, c.nombre AS cliente_nombre, c.empresa
      FROM activos a
      JOIN clientes c ON a.cliente_id = c.id
      ORDER BY a.fecha_registro DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/activos', async (req, res) => {
  const { cliente_id, nombre, tipo, modelo, numero_serie, estado, fecha_compra, garantia_hasta } = req.body;
  if (!cliente_id || !nombre) {
    return res.status(400).json({ error: 'Cliente y nombre del activo son obligatorios.' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO activos (cliente_id, nombre, tipo, modelo, numero_serie, estado, fecha_compra, garantia_hasta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [cliente_id, nombre, tipo || 'Otro', modelo || null, numero_serie || null, estado || 'Operativo', fecha_compra || null, garantia_hasta || null]
    );
    res.status(201).json({ id: result.insertId, mensaje: 'Activo registrado correctamente.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/activos/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM activos WHERE id = ?', [req.params.id]);
    res.json({ mensaje: 'Activo eliminado.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const [[{ total_clientes }]]   = await pool.query('SELECT COUNT(*) AS total_clientes FROM clientes');
    const [[{ tickets_abiertos }]] = await pool.query("SELECT COUNT(*) AS tickets_abiertos FROM tickets WHERE estado IN ('Abierto','En Proceso')");
    const [[{ total_activos }]]    = await pool.query('SELECT COUNT(*) AS total_activos FROM activos');
    const [[{ activos_criticos }]] = await pool.query("SELECT COUNT(*) AS activos_criticos FROM activos WHERE estado IN ('Dañado','En Mantenimiento')");
    res.json({ total_clientes, tickets_abiertos, total_activos, activos_criticos });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 NexusDesk corriendo en http://0.0.0.0:${PORT}`);
  console.log(`   Accede desde el host en: http://172.22.249.172:${PORT}`);
});