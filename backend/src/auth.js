import jwt from 'jsonwebtoken';
import { query, num } from './db.js';

export function firmarToken(usuario) {
  return jwt.sign(
    { id: usuario.id, rol: usuario.rol, nombre: usuario.nombre },
    process.env.JWT_SECRET,
    { expiresIn: '10h' }
  );
}

// ---------------------------------------------------------------------------
// Caché de la comprobación de usuario
// ---------------------------------------------------------------------------
// Cada petición tiene que confirmar contra la base que la cuenta del token
// sigue existiendo y activa. Esa consulta costaba un viaje de ida y vuelta
// completo (~70 ms contra TiDB) en TODAS las peticiones, antes de empezar a
// hacer el trabajo real. Aquí se guarda el resultado unos segundos.
//
// El riesgo de guardarlo es que una cuenta desactivada siga entrando hasta que
// la entrada caduque. Por eso la ventana es corta y, sobre todo, porque
// usuarios.js llama a olvidarUsuario() al editar o desactivar a alguien: el
// efecto es inmediato y la caché nunca queda vieja por una acción del sistema.
const VIDA_CACHE = 15_000;
const cache = new Map();

export function olvidarUsuario(id) {
  if (id === undefined) cache.clear();
  else cache.delete(Number(id));
}

async function cargarUsuario(id) {
  const guardado = cache.get(id);
  if (guardado && guardado.vence > Date.now()) return guardado.usuario;

  const { rows } = await query(
    `SELECT id, nombre, rol, activo FROM usuarios WHERE id = $1`, [num(id)]);
  const usuario = rows[0] ?? null;
  cache.set(id, { usuario, vence: Date.now() + VIDA_CACHE });
  return usuario;
}

// Exige un token válido en el encabezado Authorization: Bearer <token>
export function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Inicia sesión para continuar.' });

  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
  }

  if (!['admin', 'medico'].includes(claims.rol))
    return res.status(403).json({ error: 'Este rol ya no tiene acceso al sistema.' });

  cargarUsuario(Number(claims.id))
    .then(usuario => {
      if (!usuario || Number(usuario.activo) !== 1)
        return res.status(401).json({ error: 'Tu cuenta está inactiva. Contacta al administrador.' });
      if (!['admin', 'medico'].includes(usuario.rol))
        return res.status(403).json({ error: 'Este rol ya no tiene acceso al sistema.' });
      req.user = { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol };
      next();
    })
    .catch(next);
}

// Exige uno de los roles indicados
export const requireRol = (...roles) => (req, res, next) =>
  roles.includes(req.user.rol)
    ? next()
    : res.status(403).json({ error: 'No tienes permiso para esta acción.' });

// Envuelve rutas async para que los errores lleguen al manejador central
export const ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Error con código HTTP, para lanzarlo desde las rutas
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
