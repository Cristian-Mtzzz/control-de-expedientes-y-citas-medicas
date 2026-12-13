import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { ROLES, iniciales } from '../utils.js';
import Modal from '../components/Modal.jsx';

// Colores para la columna del médico en la agenda. Son seis porque un
// consultorio no tiene veinte médicos a la vez y seis tonos se distinguen de
// un vistazo; más allá se vuelven indistinguibles. No hay rojo: en este
// sistema el rojo significa alergia o control vencido y no se presta.
const COLORES = [
  { hex: '#1b4332', nombre: 'Verde' },
  { hex: '#2d6a9f', nombre: 'Azul' },
  { hex: '#b06a12', nombre: 'Ámbar' },
  { hex: '#7b3f6e', nombre: 'Morado' },
  { hex: '#16706b', nombre: 'Turquesa' },
  { hex: '#52603f', nombre: 'Oliva' },
];

function UsuarioForm({ u, onClose, onSaved }) {
  const [f, setF] = useState(u ? { ...u, especialidad: u.especialidad || '', password: '' } : { nombre: '', email: '', rol: 'medico', especialidad: '', color: '#1b4332', activo: true, logo_data: null, password: '' });
  const [err, setErr] = useState('');
  const [leyendoLogo, setLeyendoLogo] = useState(false);
  const lectorLogo = useRef(null);
  const set = k => e => setF(x => ({ ...x, [k]: e.target.value }));
  function cargarLogo(e) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    lectorLogo.current?.abort();
    lectorLogo.current = null;
    setLeyendoLogo(false);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(archivo.type)) {
      setErr('Elige una imagen PNG, JPG o WebP.');
      return;
    }
    if (archivo.size > 1024 * 1024) {
      setErr('El logo debe pesar como máximo 1 MB.');
      return;
    }
    const lector = new FileReader();
    lectorLogo.current = lector;
    setLeyendoLogo(true);
    lector.onload = () => {
      if (lectorLogo.current !== lector) return;
      lectorLogo.current = null;
      setF(x => ({ ...x, logo_data: String(lector.result) }));
      setErr('');
      setLeyendoLogo(false);
    };
    lector.onerror = () => {
      if (lectorLogo.current !== lector) return;
      lectorLogo.current = null;
      setErr('No se pudo leer el archivo de imagen.');
      setLeyendoLogo(false);
    };
    lector.readAsDataURL(archivo);
  }
  function quitarLogo() {
    lectorLogo.current?.abort();
    lectorLogo.current = null;
    setLeyendoLogo(false);
    setF(x => ({ ...x, logo_data: null }));
  }
  async function guardar(e) {
    e.preventDefault(); setErr('');
    try {
      if (u) await api('/usuarios/' + u.id, { method: 'PUT', body: f });
      else await api('/usuarios', { method: 'POST', body: f });
      onSaved();
    } catch (e2) { setErr(e2.message); }
  }

  const esMedico = f.rol === 'medico';
  // Un médico que ya tenía un color fuera de la paleta (los de la carga
  // inicial, por ejemplo) no debe quedar sin nada marcado: entonces el botón
  // de color libre muestra el suyo y aparece como el elegido.
  const color = (f.color || '').toLowerCase();
  const esPreset = COLORES.some(c => c.hex === color);

  return (
    <Modal title={u ? 'Editar usuario' : 'Nuevo usuario'} onClose={onClose}>
      <form onSubmit={guardar}>
        <div className="body">
          {/* El formulario va por bloques: quién es, con qué entra y cómo se
              ve en la agenda. Antes eran diez campos seguidos sin jerarquía. */}
          <section className="bloque">
            <div className="bloque-cab"><h3>Quién es</h3></div>
            <div className="f"><label htmlFor="us-nom">Nombre completo</label><input id="us-nom" placeholder="Ej. Dra. Mariela Andino" value={f.nombre} onChange={set('nombre')} /></div>
            <div className="f">
              <span className="rotulo">Rol</span>
              <div className="segmented" role="group" aria-label="Rol">
                {Object.entries(ROLES).map(([k, l]) => (
                  <button type="button" key={k} className={f.rol === k ? 'on' : ''} aria-pressed={f.rol === k}
                          onClick={() => setF(x => ({ ...x, rol: k, especialidad: k === 'medico' ? x.especialidad : '' }))}>{l}</button>
                ))}
              </div>
            </div>
            {esMedico && <div className="f"><label htmlFor="us-esp">Especialidad</label><input id="us-esp" placeholder="Ej. Medicina interna" value={f.especialidad} onChange={set('especialidad')} /></div>}
          </section>

          <section className="bloque">
            <div className="bloque-cab"><h3>Cómo entra al sistema</h3></div>
            <div className="f2">
              <div className="f"><label htmlFor="us-mail">Correo</label><input id="us-mail" type="email" autoComplete="off" value={f.email} onChange={set('email')} /></div>
              <div className="f"><label htmlFor="us-pass">{u ? 'Nueva contraseña' : 'Contraseña'}</label><input id="us-pass" type="password" autoComplete="new-password" placeholder={u ? 'Dejar vacío para no cambiarla' : 'Mínimo 8 caracteres'} value={f.password} onChange={set('password')} /></div>
            </div>
            <div className="f">
              <span className="rotulo">Estado de la cuenta</span>
              <div className="segmented" role="group" aria-label="Estado de la cuenta">
                <button type="button" className={f.activo ? 'on' : ''} aria-pressed={f.activo}
                        onClick={() => setF(x => ({ ...x, activo: true }))}>Activa</button>
                <button type="button" className={!f.activo ? 'on' : ''} aria-pressed={!f.activo}
                        onClick={() => setF(x => ({ ...x, activo: false }))}>Inactiva</button>
              </div>
              <small className="ayuda">Una cuenta inactiva no puede entrar, pero su historial y sus citas se conservan.</small>
            </div>
          </section>

          {esMedico && <section className="bloque">
            <div className="bloque-cab"><h3>Cómo se ve en la agenda</h3></div>
            <div className="f">
              <span className="rotulo">Color de su columna</span>
              <div className="swatches" role="group" aria-label="Color de su columna">
                {COLORES.map(c => (
                  <button type="button" key={c.hex} className={'swatch' + (color === c.hex ? ' on' : '')}
                          style={{ '--sw': c.hex }} aria-pressed={color === c.hex} title={c.nombre}
                          onClick={() => setF(x => ({ ...x, color: c.hex }))}>
                    <span className="sr-only">{c.nombre}</span>
                  </button>
                ))}
                <label className={'swatch custom' + (esPreset ? '' : ' on')}
                       style={esPreset ? undefined : { '--sw': f.color }} title="Otro color">
                  <span className="sr-only">Otro color</span>
                  <input type="color" value={f.color} onChange={set('color')} />
                </label>
              </div>
            </div>
            {/* Vista previa real: es la misma cabecera que verá en la agenda. */}
            <div className="agenda-preview" style={{ '--doc': f.color }}>
              <span className="doctor-dot" aria-hidden="true" />
              <div>
                <b>{f.nombre.trim() || 'Nombre del médico'}</b>
                <small>{f.especialidad.trim() || 'Especialidad'}</small>
              </div>
              <span className="num">0 citas</span>
            </div>
            <div className="f">
              <span className="rotulo">Logo</span>
              <div className="logo-editor">
                <div className="logo-preview">
                  {f.logo_data ? <img src={f.logo_data} alt="Vista previa del logo" /> : <span>Sin logo</span>}
                </div>
                <div className="logo-actions">
                  <div className="row">
                    <label className="file-pick">
                      <span className="btn sm">{f.logo_data ? 'Cambiar imagen' : 'Elegir imagen'}</span>
                      <input id="us-logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={cargarLogo} />
                    </label>
                    {f.logo_data && <button type="button" className="btn sm" onClick={quitarLogo}>Quitar</button>}
                  </div>
                  <small className="ayuda">PNG, JPG o WebP, hasta 1 MB. Aparece en su barra lateral.</small>
                </div>
              </div>
            </div>
          </section>}

          {err && <div className="err">{err}</div>}
        </div>
        <footer>
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn primary" disabled={leyendoLogo}>{leyendoLogo ? 'Leyendo imagen…' : u ? 'Guardar cambios' : 'Crear usuario'}</button>
        </footer>
      </form>
    </Modal>
  );
}

export default function Usuarios() {
  const { toast } = useOutletContext();
  const [rows, setRows] = useState(null);
  const [modal, setModal] = useState(null);
  const cargar = useCallback(() => { api('/usuarios').then(setRows); }, []);
  useEffect(cargar, [cargar]);
  async function editar(u) {
    try { setModal({ u: await api('/usuarios/' + u.id) }); }
    catch (e) { toast(e.message); }
  }

  const medicos = rows?.filter(u => u.rol === 'medico').length ?? 0;
  // Una cuenta inactiva no puede entrar pero sigue en la lista: conviene que
  // el administrador vea de una que hay alguna, sin repasar fila por fila.
  const inactivas = rows?.filter(u => !u.activo).length ?? 0;

  return (
    <>
      <header className="directorio">
        <div className="directorio-cab">
          <div><h1>Equipo</h1><p>Médicos y personal con acceso al sistema.</p></div>
          <div className="directorio-acciones">
            <button className="btn primary new-appointment" onClick={() => setModal({ u: null })}><span aria-hidden="true">+</span> Nuevo usuario</button>
          </div>
        </div>
        <div className="cifras">
          <div className="cifra"><b>{rows ? rows.length : '—'}</b><span>{rows?.length === 1 ? 'Cuenta' : 'Cuentas'}</span></div>
          <div className="cifra"><b>{rows ? medicos : '—'}</b><span>{medicos === 1 ? 'Médico' : 'Médicos'}</span></div>
          <div className="cifra"><b>{rows ? inactivas : '—'}</b><span>{inactivas === 1 ? 'Cuenta inactiva' : 'Cuentas inactivas'}</span></div>
        </div>
      </header>
      <div className="tablewrap team-table"><table>
        <thead><tr><th>Usuario</th><th>Rol</th><th>Especialidad</th><th>Pacientes</th><th>Estado</th><th /></tr></thead>
        <tbody>
          {rows === null ? Array.from({ length: 4 }, (_, i) => (
            <tr key={i} className="skeleton-row" aria-hidden="true">
              {Array.from({ length: 6 }, (__, j) => <td key={j}><span className="skeleton" /></td>)}
            </tr>))
            : rows.map(u => (
              <tr key={u.id} className={u.activo ? '' : 'off'}>
                <td>
                  <span className="person">
                    {/* El monograma lleva el color del médico: es el mismo con
                        el que aparece su columna en la agenda. */}
                    <span className={'person-avatar' + (u.rol === 'medico' ? ' tinte' : '')}
                          style={u.rol === 'medico' ? { '--doc': u.color } : undefined} aria-hidden="true">
                      {iniciales(u.nombre)}
                    </span>
                    <span className="person-copy">
                      <b>{u.nombre}</b>
                      <small>{u.email}</small>
                    </span>
                  </span>
                </td>
                <td><span className={'chip' + (u.rol === 'medico' ? ' seg' : '')}>{ROLES[u.rol]}</span></td>
                <td>{u.especialidad || <span className="vacio">—</span>}</td>
                <td className="mono">{u.rol === 'medico' ? u.pacientes : <span className="vacio">—</span>}</td>
                <td>{u.activo ? <span className="pill ok">Activa</span> : <span className="pill neutral">Inactiva</span>}</td>
                <td className="acciones"><button className="btn sm" onClick={() => editar(u)}>Editar</button></td>
              </tr>
            ))}
        </tbody>
      </table></div>
      {modal && <UsuarioForm u={modal.u} onClose={() => setModal(null)} onSaved={() => { setModal(null); toast('Usuario guardado'); cargar(); }} />}
    </>
  );
}
