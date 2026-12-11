// Acceso a MySQL / TiDB Cloud con mysql2.
//
// Este archivo es la ÚNICA parte del servidor que sabe qué base de datos hay
// detrás. Las rutas siguen escribiendo SQL con parámetros numerados ($1, $2, …)
// y aquí se traducen a los marcadores posicionales que usa MySQL (?).
//
// La versión anterior hablaba con Oracle (ver db/oracle/schema.oracle.sql).
// El cambio se concentró aquí: las rutas no cambiaron, porque este módulo
// exporta las mismas funciones de siempre (query, tx, hoy, num, str, clob,
// fecha, iniciarPool, cerrarPool).
import mysql from 'mysql2/promise';

let poolPromesa = null;

// Cuántas conexiones mantiene abiertas el pool. Se abren todas al arrancar
// (ver calentar), así que una petición nunca paga el handshake TLS.
const CONEXIONES = Math.max(2, Number(process.env.DB_POOL) || 6);

// Abre de golpe todas las conexiones del pool y las devuelve. Sin esto, la
// primera vez que llegan varias peticiones a la vez cada una abre su propia
// conexión y paga el handshake: medido, 4 consultas en paralelo tardan 440 ms
// con el pool frío y 81 ms con el pool ya abierto.
async function calentar(pool) {
  const conns = await Promise.all(
    Array.from({ length: CONEXIONES }, () => pool.getConnection())
  );
  conns.forEach(c => c.release());
  return pool;
}

// Crea el pool de conexiones (una sola vez, aunque lo llamen varias partes a la
// vez) y comprueba de inmediato que las credenciales sirvan, para que el
// servidor falle al arrancar y no en la primera consulta.
export function iniciarPool() {
  if (!poolPromesa) {
    const pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 4000,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      // TiDB Cloud solo acepta conexiones cifradas. Se usan las autoridades
      // certificadoras del sistema; no hace falta descargar ningún .pem.
      ssl: process.env.DB_SSL === 'false' ? undefined : { minVersion: 'TLSv1.2' },
      waitForConnections: true,
      connectionLimit: CONEXIONES,
      // Abrir una conexión cuesta un handshake TLS completo (medido: ~1.1 s
      // la primera, y la base está en otra región). Estas dos opciones evitan
      // que las conexiones inactivas se cierren y haya que rehacerlo: el
      // keepalive manda tráfico cada tanto, e idleTimeout las conserva.
      enableKeepAlive: true,
      keepAliveInitialDelay: 10_000,
      idleTimeout: 10 * 60_000,
      // Las fechas llegan como texto 'YYYY-MM-DD', que es lo que espera el
      // cliente; así no dependen de la zona horaria del proceso.
      dateStrings: true,
      timezone: 'Z',
      charset: 'utf8mb4_general_ci',
      supportBigNumbers: true,
    });
    poolPromesa = calentar(pool)
      .catch(e => { poolPromesa = null; pool.end().catch(() => {}); throw e; });
  }
  return poolPromesa;
}

export async function cerrarPool() {
  if (poolPromesa) {
    const p = poolPromesa;
    poolPromesa = null;
    await (await p).end();
  }
}

// ---------------------------------------------------------------------------
// Parámetros
// ---------------------------------------------------------------------------
// MySQL no necesita que se declare el tipo de un parámetro, ni siquiera cuando
// el valor es NULL. Estos ayudantes se conservan porque las rutas los usan, y
// porque siguen haciendo algo útil: convertir la cadena vacía en NULL.
export const num = v => (v === null || v === undefined || v === '' ? null : Number(v));
export const str = v => (v === null || v === undefined || v === '' ? null : String(v));
export const clob = str;

// Recibe 'YYYY-MM-DD' (o un Date) y lo deja listo para una columna DATE
export const fecha = v => {
  if (!v) return null;
  if (v instanceof Date) return aTexto(v);
  return String(v).slice(0, 10);
};

// Por si alguna ruta todavía envía el {val, type} que pedía node-oracledb
const valor = v =>
  (v !== null && typeof v === 'object' && !(v instanceof Date) && 'val' in v)
    ? (v.val === undefined ? null : v.val)
    : (v === undefined ? null : v);

// $1, $2, … -> ?, ?, …  Se respeta el orden de aparición, así que un parámetro
// repetido o fuera de orden ($2 antes que $1) se resuelve bien.
function convertir(sql, params = []) {
  const valores = [];
  const texto = sql.replace(/\$(\d+)/g, (_, n) => { valores.push(valor(params[Number(n) - 1])); return '?'; });
  return [texto, valores];
}

// ---------------------------------------------------------------------------
// Resultados
// ---------------------------------------------------------------------------
const z = n => String(n).padStart(2, '0');
const aTexto = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;

// MySQL no tiene "RETURNING id": el id generado viene en insertId.
const PIDE_ID = /\s*returning\s+id\s*$/i;

async function ejecutar(conn, sql, params) {
  let [texto, valores] = convertir(String(sql).trim(), params);
  const pideId = PIDE_ID.test(texto);
  if (pideId) texto = texto.replace(PIDE_ID, '');
  texto = texto.replace(/;\s*$/, '');

  // Se usa query() y no execute(). execute() prepara la sentencia en el
  // servidor, y esa preparación es un viaje de ida y vuelta extra la primera
  // vez que cada SQL se ejecuta en cada conexión del pool. Contra una base en
  // la nube eso se nota: medido contra TiDB en us-east-1, la misma consulta
  // tarda 129 ms con execute() la primera vez y 65 ms con query(). Como el
  // pool rota entre varias conexiones, ese "primera vez" vuelve a pagarse una
  // y otra vez. query() escapa los valores en el cliente, así que los
  // parámetros siguen yendo separados del SQL y no hay riesgo de inyección.
  const [r] = valores.length ? await conn.query(texto, valores) : await conn.query(texto);

  if (Array.isArray(r)) return { rows: r, rowsAffected: r.length };
  if (pideId) return { rows: [{ id: r.insertId }], rowsAffected: r.affectedRows };
  return { rows: [], rowsAffected: r.affectedRows ?? 0 };
}

// Una consulta suelta (se confirma sola)
export async function query(sql, params) {
  const pool = await iniciarPool();
  const conn = await pool.getConnection();
  try {
    return await ejecutar(conn, sql, params);
  } finally {
    conn.release();
  }
}

// Ejecuta fn dentro de una transacción; si algo falla, se revierte todo
export async function tx(fn) {
  const pool = await iniciarPool();
  const conn = await pool.getConnection();
  const db = { query: (sql, params) => ejecutar(conn, sql, params) };
  try {
    await conn.beginTransaction();
    const resultado = await fn(db);
    await conn.commit();
    return resultado;
  } catch (e) {
    await conn.rollback().catch(() => {});
    throw e;
  } finally {
    conn.release();
  }
}

// Fecha local de hoy en formato YYYY-MM-DD (usa TZ del .env)
export function hoy() {
  return aTexto(new Date());
}
