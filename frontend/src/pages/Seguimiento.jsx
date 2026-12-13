import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../api.js';
import { diffDays, fCorta, hoy, iniciales, plazoSeg } from '../utils.js';
import CitaForm from '../components/CitaForm.jsx';
import { Confirmar } from '../components/Modal.jsx';

const TABS = [['pendiente', 'Pendientes de agendar'], ['agendado', 'Agendados'], ['todos', 'Todos']];

export default function Seguimiento() {
  const { toast, refrescarNav } = useOutletContext();
  const [tab, setTab] = useState('pendiente');
  const [todos, setTodos] = useState([]);
  const [modal, setModal] = useState(null);

  const cargar = useCallback(() => { api('/seguimientos?estado=todos').then(setTodos); refrescarNav(); }, [refrescarNav]);
  useEffect(cargar, [cargar]);

  const lista = todos.filter(s => tab === 'todos' || s.estado === tab);
  const cnt = k => (k === 'todos' ? todos.length : todos.filter(s => s.estado === k).length);

  // Lo que esta pantalla existe para contestar: cuántos controles se pasaron
  // de fecha, cuántos están por vencer y cuántos ya tienen cita. Se cuenta en
  // el cliente porque la lista completa ya está descargada.
  // "Vencidos o para hoy" es la misma cuenta que el contador rojo de la barra
  // lateral y la misma tarjeta de la agenda: si fueran definiciones distintas,
  // la pantalla diría 1 donde la barra dice 2 y nadie sabría a cuál creerle.
  const pendientes = todos.filter(s => s.estado === 'pendiente');
  const vencidos = pendientes.filter(s => diffDays(hoy(), s.fecha_objetivo) <= 0).length;
  const estaSemana = pendientes.filter(s => {
    const d = diffDays(hoy(), s.fecha_objetivo);
    return d >= 1 && d <= 7;
  }).length;
  const agendados = cnt('agendado');
  // El filo superior del panel resume el estado de la lista en un color, la
  // misma señal que usa el resto del sistema: rojo hay que actuar hoy, ámbar
  // viene en camino, verde no hay nada pendiente de fecha.
  const nivel = vencidos ? 'vencido' : estaSemana ? 'proximo' : 'claro';

  return (
    <>
      <header className={'triaje ' + nivel}>
        <div className="triaje-cab">
          <h1>Seguimiento</h1>
          <p>Controles indicados al atender una cita. Agendá la cita subsiguiente antes de que venza el plazo.</p>
        </div>
        <div className="cifras">
          <div className={'cifra' + (vencidos ? ' urge' : '')}>
            <b>{vencidos}</b><span>Vencidos o para hoy</span>
          </div>
          <div className="cifra">
            <b>{estaSemana}</b><span>Vencen esta semana</span>
          </div>
          <div className="cifra">
            <b>{agendados}</b><span>{agendados === 1 ? 'Ya tiene cita' : 'Ya tienen cita'}</span>
          </div>
        </div>
      </header>
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l} <span className="mono">{cnt(k)}</span></button>)}
      </div>
      <div className="tablewrap"><table>
        <thead><tr><th>Paciente</th><th>Médico</th><th>Motivo del control</th><th>Fecha objetivo</th><th>Plazo</th><th></th></tr></thead>
        <tbody>{lista.length ? lista.map(s => {
          const pl = plazoSeg(s);
          return (
            <tr key={s.id}>
              <td>
                <span className="person">
                  <span className="person-avatar" aria-hidden="true">{iniciales(s.paciente)}</span>
                  <span className="person-copy">
                    <Link to={'/pacientes/' + s.paciente_id}><b>{s.paciente}</b></Link>
                    <small className="mono">{s.telefono}</small>
                  </span>
                </span>
              </td>
              <td>{s.medico}</td><td>{s.motivo}</td><td>{fCorta(s.fecha_objetivo)}</td>
              <td><span className={'pill ' + pl.cls}>{pl.txt}</span></td>
              <td className="acciones">{s.estado === 'pendiente' && <>
                <button className="btn sm primary" onClick={() => setModal({ tipo: 'cita', s })}>Agendar</button>
                <button className="btn sm" onClick={() => setModal({ tipo: 'cerrar', s })}>Cerrar</button>
              </>}</td>
            </tr>
          );
        }) : <tr><td colSpan="6">
          <div className="empty-state">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" /></svg>
            <b>Nada en esta lista</b>
            <span>Los controles aparecen acá cuando indicás un próximo control al atender una cita.</span>
          </div></td></tr>}</tbody>
      </table></div>

      {modal?.tipo === 'cita' && <CitaForm
        pre={{ titulo: 'Agendar cita subsiguiente', paciente_id: modal.s.paciente_id, medico_id: modal.s.medico_id, tipo: 'subsiguiente', motivo: modal.s.motivo, seguimiento_id: modal.s.id, fecha: modal.s.fecha_objetivo }}
        onClose={() => setModal(null)} onSaved={() => { setModal(null); toast('Cita subsiguiente agendada'); cargar(); }} />}
      {modal?.tipo === 'cerrar' && <Confirmar peligro title="Cerrar seguimiento" okLabel="Cerrar seguimiento" onClose={() => setModal(null)}
        onOk={async () => { try { await api(`/seguimientos/${modal.s.id}/cerrar`, { method: 'PATCH' }); toast('Seguimiento cerrado'); cargar(); } catch (e) { toast(e.message); } }}>
        ¿Cerrar el seguimiento de <b>{modal.s.paciente}</b> sin agendar cita? Úsalo cuando ya no necesita el control o no se le pudo contactar.</Confirmar>}
    </>
  );
}
