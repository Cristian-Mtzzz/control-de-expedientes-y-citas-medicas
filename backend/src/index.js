import express from 'express';
import cors from 'cors';
import { requireAuth } from './auth.js';
import { iniciarPool, cerrarPool } from './db.js';
import authRoutes from './routes/auth.js';
import usuariosRoutes from './routes/usuarios.js';
import pacientesRoutes from './routes/pacientes.js';
import citasRoutes from './routes/citas.js';
import seguimientosRoutes from './routes/seguimientos.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/salud', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/usuarios', requireAuth, usuariosRoutes);
app.use('/api/pacientes', requireAuth, pacientesRoutes);
app.use('/api/citas', requireAuth, citasRoutes);
app.use('/api/seguimientos', requireAuth, seguimientosRoutes);

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

// Manejo central de errores. MySQL trae el código numérico en err.errno
// (por ejemplo 1062 = se repitió un valor único).
const ERR_DATOS = new Set([
  1048, // columna obligatoria en NULL
  1264, // valor fuera de rango
  1265, // valor que no está en la lista del ENUM (rol, sexo, tipo, estado)
  1366, // tipo de dato incorrecto para la columna
  1406, // texto demasiado largo
  1451, // borrado bloqueado por una fila que lo referencia
  1452, // la fila referenciada no existe
  3819, // restricción CHECK incumplida
  4025, // restricción CHECK incumplida (MySQL 8)
]);
app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.errno === 1062)
    return res.status(409).json({ error: 'Ya existe un registro con ese dato único (identidad o correo).' });
  if (ERR_DATOS.has(err.errno))
    return res.status(400).json({ error: 'Los datos enviados no cumplen las reglas de la base de datos.' });
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

const port = process.env.PORT || 4000;

try {
  await iniciarPool();
} catch (e) {
  console.error('\nNo se pudo conectar a la base de datos MySQL / TiDB Cloud.');
  console.error(`Detalle: ${e.message.split('\n')[0]}`);
  console.error('\nRevisa que en backend/.env estén bien DB_HOST, DB_PORT, DB_USER,');
  console.error('DB_PASSWORD y DB_NAME, y que tu IP esté permitida en TiDB Cloud.\n');
  process.exit(1);
}

const server = app.listen(port, '127.0.0.1', () => console.log(`API lista en http://localhost:${port}`));

// Cierra el pool de conexiones al detener el servidor (Ctrl + C)
for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => {
    server.close(async () => {
      await cerrarPool().catch(() => {});
      process.exit(0);
    });
  });
}
