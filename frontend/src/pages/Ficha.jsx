import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ESTADOS, abierta, edad, fCorta, fLarga, hoy, iniciales, plazoSeg } from '../utils.js';
import Modal from '../components/Modal.jsx';
import PacienteForm from '../components/PacienteForm.jsx';
import CitaForm from '../components/CitaForm.jsx';
import AtenderForm from '../components/AtenderForm.jsx';

// Una nota es una entrada del expediente: fecha y autor arriba, los campos
// clínicos en pares debajo. Las notas se apilan sobre una línea de tiempo que
// dibuja el contenedor, no la nota, para que una nota suelta (la que se abre
// desde el historial) se vea igual sin la línea.
export function Nota({ n }) {
  return (
    <article className="nota">
      <div className="nota-cab">
        <b>{fLarga(n.fecha)}</b>
        <span>{n.medico}</span>
      </div>
      <dl className="nota-campos">
        <dt>Motivo</dt><dd>{n.motivo}</dd>
        {n.examen && <><dt>Hallazgos</dt><dd>{n.examen}</dd></>}
        <dt>Diagnóstico</dt><dd>{n.diagnostico}</dd>
        {n.tratamiento && <><dt>Tratamiento</dt><dd>{n.tratamiento}</dd></>}
        {n.indicaciones && <><dt>Indicaciones</dt><dd>{n.indicaciones}</dd></>}
      </dl>
    </article>
  );
}

export function NotaView({ citaId }) {
  const [n, setN] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/citas/${citaId}/nota`).then(setN).catch(e => setErr(e.message)); }, [citaId]);
  if (err) return <p className="note">{err}</p>;
  return n ? <Nota n={n} /> : <p className="note">Cargando…</p>;
}

export default function Ficha() {
  const { id } = useParams();
  const { usuario } = useAuth();
  const { toast } = useOutletContext();
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  const [modal, setModal] = useState(null);
  const esMedico = usuario.rol === 'medico';

  const cargar = useCallback(() => { api('/pacientes/' + id).then(setP).catch(e => setErr(e.message)); }, [id]);
  useEffect(cargar, [cargar]);

  if (err) return <><Link to="/pacientes" className="note">← Pacientes</Link><h1>Paciente no disponible</h1><p className="note">{err}</p></>;
  if (!p) return <div className="cargando">Cargando…</div>;
  const cerrar = () => setModal(null);
  const nombre = p.nombres + ' ' + p.apellidos;

  return (
    <>
      <Link to="/pacientes" className="ficha-volver">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        Pacientes
      </Link>
      {/* La cabecera es la portada del expediente: quién es el paciente, lo que
          hay que saber antes de abrir nada y, si tiene alergias, el aviso
          pegado a la persona. El color es el de su médico, el mismo de su
          columna en la agenda. */}
      <header className="ficha-id" style={p.medico_color ? { '--doc': p.medico_color } : undefined}>
        <div className="ficha-id-main">
          <span className="ficha-mono" aria-hidden="true">{iniciales(nombre)}</span>
          <div className="ficha-id-copy">
            <h1>{nombre}</h1>
            {/* Pares etiqueta/valor en vez de una cadena con puntos: cada dato
                se encuentra con la vista sin tener que leer la línea entera. */}
            <div className="meta">
              <span><span className="meta-k">Edad</span><span className="meta-v">{edad(p.fecha_nac)}</span></span>
              <span><span className="meta-k">Sexo</span><span className="meta-v">{p.sexo === 'F' ? 'Femenino' : 'Masculino'}</span></span>
              <span><span className="meta-k">Identidad</span><span className="meta-v mono">{p.dni || 'Sin registrar'}</span></span>
              {p.sangre && <span><span className="meta-k">Sangre</span><span className="meta-v">{p.sangre}</span></span>}
              <span><span className="meta-k">Médico tratante</span><span className="meta-v">{p.medico || '—'}</span></span>
            </div>
          </div>
          <div className="row ficha-acciones">
            <button className="btn" onClick={() => setModal({ tipo: 'editar' })}>Editar datos</button>
            <button className="btn primary" onClick={() => setModal({ tipo: 'cita', pre: { paciente_id: p.id, medico_id: esMedico ? usuario.id : p.medico_id } })}>Nueva cita</button>
          </div>
        </div>
        {/* Las alergias son el dato que no se puede pasar por alto al recetar:
            cierran la cabecera a todo lo ancho, no son una etiqueta más. */}
        {p.alergias && <p className="alergia">
          <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" />
          </svg>
          Alergias: {p.alergias}
        </p>}
      </header>

      <div className="grid2">
        <div className="stack">
          <section className="card">
            <div className="card-head"><h3>Datos de contacto</h3></div>
            <dl className="datos">
              <dt>Teléfono</dt><dd className="mono">{p.telefono}</dd>
              <dt>Correo</dt><dd>{p.email || '—'}</dd>
              <dt>Dirección</dt><dd>{p.direccion || '—'}</dd>
              <dt>Nacimiento</dt><dd>{fCorta(p.fecha_nac)}</dd>
              <dt>Emergencia</dt><dd>{p.contacto_emergencia || '—'}</dd>
            </dl>
          </section>
          <section className="card">
            <div className="card-head">
              <h3>Seguimiento</h3>
              {p.seguimientos.length > 0 && <span className="card-count">{p.seguimientos.length}</span>}
            </div>
            {p.seguimientos.length ? p.seguimientos.map(s => {
              const pl = plazoSeg(s);
              return (
                <div className="seg-item" key={s.id}>
                  <div className="seg-copy">
                    <b>{s.motivo}</b>
                    <small>{s.medico}</small>
                  </div>
                  <div className="seg-accion">
                    <span className={'pill ' + pl.cls}>{pl.txt}</span>
                    <small className="seg-fecha">Objetivo {fCorta(s.fecha_objetivo)}</small>
                    {s.estado === 'pendiente' && <button className="btn sm" onClick={() => setModal({ tipo: 'cita', pre: { titulo: 'Agendar cita subsiguiente', paciente_id: p.id, medico_id: s.medico_id, tipo: 'subsiguiente', motivo: s.motivo, seguimiento_id: s.id, fecha: s.fecha_objetivo } })}>Agendar</button>}
                  </div>
                </div>
              );
            }) : <p className="note">Sin seguimientos abiertos.</p>}
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <div className="card-head">
              <h3>Historial de citas</h3>
              {p.citas.length > 0 && <span className="card-count">{p.citas.length}</span>}
            </div>
            <div className="tablewrap ficha-tabla"><table>
              <thead><tr><th>Fecha</th><th>Médico</th><th>Tipo</th><th>Motivo</th><th>Estado</th><th /></tr></thead>
              <tbody>{p.citas.length ? p.citas.map(c => (
                <tr key={c.id}>
                  <td>{fCorta(c.fecha)}<small className="mono">{c.hora}</small></td>
                  <td>{c.medico}</td>
                  <td>{c.tipo === 'subsiguiente' ? <span className="chip seg">Subsiguiente</span> : <span className="chip">Primera vez</span>}</td>
                  <td>{c.motivo}</td>
                  <td><span className={'pill ' + c.estado}>{ESTADOS[c.estado]}</span></td>
                  {/* tiene_nota llega como 0 o 1: sin la doble negación, React
                      pinta el 0 al lado del estado. */}
                  <td className="acciones">
                    {!!c.tiene_nota && esMedico && <button className="btn sm ghost" onClick={() => setModal({ tipo: 'nota', c })}>Ver nota</button>}
                    {abierta(c) && esMedico && c.medico_id === usuario.id && c.fecha <= hoy() && <button className="btn sm primary" onClick={() => setModal({ tipo: 'atender', c: { ...c, paciente: nombre } })}>Atender</button>}
                  </td>
                </tr>
              )) : <tr><td colSpan="6" className="empty">Sin citas registradas.</td></tr>}</tbody>
            </table></div>
          </section>
          <section className="card">
            <div className="card-head">
              <h3>Notas clínicas</h3>
              {esMedico && p.notas.length > 0 && <span className="card-count">{p.notas.length}</span>}
            </div>
            {!esMedico ? <div className="locked">
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                Las notas clínicas solo las pueden ver los médicos.
              </div>
              : p.notas.length ? <div className="notas">{p.notas.map(n => <Nota key={n.id} n={n} />)}</div>
              : <p className="note">Todavía no hay notas clínicas.</p>}
          </section>
        </div>
      </div>

      {modal?.tipo === 'editar' && <PacienteForm paciente={p} onClose={cerrar} onSaved={() => { cerrar(); toast('Datos actualizados'); cargar(); }} />}
      {modal?.tipo === 'cita' && <CitaForm pre={modal.pre} onClose={cerrar} onSaved={() => { cerrar(); toast('Cita agendada'); cargar(); }} />}
      {modal?.tipo === 'atender' && <AtenderForm cita={modal.c} onClose={cerrar} onSaved={m => { cerrar(); toast(m); cargar(); }} />}
      {modal?.tipo === 'nota' && <Modal title={'Nota clínica · ' + nombre} onClose={cerrar}><div className="body"><NotaView citaId={modal.c.id} /></div></Modal>}
    </>
  );
}
