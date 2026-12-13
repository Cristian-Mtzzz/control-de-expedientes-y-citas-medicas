import { useEffect } from 'react';

export default function Modal({ title, onClose, wide = false, children }) {
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'dialog' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-close" onClick={onClose} aria-label="Cerrar">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

// Confirmación de una acción. `peligro` marca las que deshacen algo (cancelar
// una cita, cerrar un seguimiento): el botón va en rojo para que no se
// confundan con guardar, que es verde en todo el sistema.
export function Confirmar({ title, children, okLabel, onOk, onClose, peligro = false }) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="body"><p className="confirmar-texto">{children}</p></div>
      <footer>
        <button className="btn" onClick={onClose}>Volver</button>
        <button className={'btn ' + (peligro ? 'danger' : 'primary')}
                onClick={async () => { await onOk(); onClose(); }}>{okLabel}</button>
      </footer>
    </Modal>
  );
}
