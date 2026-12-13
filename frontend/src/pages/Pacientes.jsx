import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { edad, fCorta, fDia, iniciales } from '../utils.js';
import PacienteForm from '../components/PacienteForm.jsx';

export default function Pacientes() {
  const { usuario } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [nuevo, setNuevo] = useState(false);

  // Busca 300 ms después de dejar de escribir
  useEffect(() => {
    const t = setTimeout(() => api('/pacientes?q=' + encodeURIComponent(q)).then(setRows), 300);
    return () => clearTimeout(t);
  }, [q]);

  // Quiénes ya van a volver y quiénes no: los segundos son a los que hay que
  // llamar. Se cuenta sobre la lista que se está viendo, filtrada o no.
  const conCita = rows ? rows.filter(p => p.proxima_cita).length : 0;

  return (
    <>
      <header className="directorio">
        <div className="directorio-cab">
          <div>
            <h1>Pacientes</h1>
            <p>{usuario.rol === 'medico' ? 'Pacientes que tienes asignados o has atendido.' : 'Todos los pacientes del consultorio, con su última y próxima cita.'}</p>
          </div>
          <div className="directorio-acciones">
            <button className="btn primary new-appointment" onClick={() => setNuevo(true)}><span aria-hidden="true">+</span> Nuevo paciente</button>
          </div>
        </div>
        {/* Las cifras siguen a la búsqueda: si la lista está filtrada, cuentan
            lo filtrado, que es lo que se tiene delante. */}
        <div className="cifras">
          <div className="cifra">
            <b>{rows ? rows.length : '—'}</b>
            <span>{q.trim() ? 'Coinciden con la búsqueda' : 'Pacientes'}</span>
          </div>
          <div className="cifra">
            <b>{rows ? conCita : '—'}</b>
            <span>Con cita próxima</span>
          </div>
          <div className="cifra">
            <b>{rows ? rows.length - conCita : '—'}</b>
            <span>Sin cita agendada</span>
          </div>
        </div>
        {/* Buscar es lo que se viene a hacer a esta pantalla, así que el campo
            cierra el panel, pegado a la tabla sobre la que actúa, en vez de
            estar arriba a la derecha lejos de la lista que filtra. */}
        <div className="directorio-buscar">
          <label className="search-field">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></svg>
            <input type="search" aria-label="Buscar paciente" placeholder="Buscar por nombre, identidad o teléfono" value={q} onChange={e => setQ(e.target.value)} />
          </label>
        </div>
      </header>
      <div className="tablewrap patient-table"><table>
        <thead><tr><th>Paciente</th><th>Identidad</th><th>Edad</th><th>Teléfono</th><th>Médico tratante</th><th>Última consulta</th><th>Próxima cita</th><th /></tr></thead>
        <tbody>
          {rows === null ? Array.from({ length: 6 }, (_, i) => (
            <tr key={i} className="skeleton-row" aria-hidden="true">
              {Array.from({ length: 8 }, (__, j) => <td key={j}><span className="skeleton" /></td>)}
            </tr>))
            : !rows.length ? <tr><td colSpan="8">
              <div className="empty-state">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></svg>
                <b>{q ? 'Sin coincidencias' : 'Todavía no hay pacientes'}</b>
                <span>{q ? 'Ningún paciente coincide con «' + q + '». Probá con el apellido o el número de identidad.' : 'Registrá el primero con el botón «Nuevo paciente».'}</span>
              </div></td></tr>
            : rows.map(p => (
              <tr key={p.id} className="click" onClick={() => nav('/pacientes/' + p.id)}>
                <td>
                  <span className="person">
                    <span className="person-avatar" aria-hidden="true">{iniciales(p.nombres + ' ' + p.apellidos)}</span>
                    <span className="person-copy">
                      <span><b>{p.apellidos}</b>, {p.nombres}</span>
                      {p.alergias && <span className="pill bad" title={p.alergias}>Alergia</span>}
                    </span>
                  </span>
                </td>
                <td className="mono">{p.dni || '—'}</td><td>{edad(p.fecha_nac)}</td><td className="mono">{p.telefono}</td>
                <td>{p.medico || '—'}</td><td>{fCorta(p.ultima_consulta)}</td>
                <td>{p.proxima_cita ? <>{fDia(p.proxima_cita)} <span className="mono">{p.proxima_cita.slice(11)}</span></> : '—'}</td>
                <td className="row-go"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></td>
              </tr>
            ))}
        </tbody>
      </table></div>
      {nuevo && <PacienteForm onClose={() => setNuevo(false)} onSaved={id => nav('/pacientes/' + id)} />}
    </>
  );
}
