import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verPass, setVerPass] = useState(false);
  const [err, setErr] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function entrar(e) {
    e.preventDefault(); setErr(''); setEnviando(true);
    try { await login(email, password); nav('/agenda'); }
    catch (e2) { setErr(e2.message); }
    finally { setEnviando(false); }
  }

  return (
    <div className="login">
      <div className="login-aura" aria-hidden="true" />
      <main className="login-card">
        <div className="login-brand">
          <svg className="brand-mark" viewBox="0 0 42 42" aria-hidden="true"><rect width="42" height="42" rx="13" fill="currentColor" /><path d="M18 9h6v9h9v6h-9v9h-6v-9H9v-6h9z" fill="#f4f2eb" /><circle cx="32" cy="10" r="4" fill="#b08d57" /></svg>
          <span><b>Consultorio</b><small>Gestión de citas</small></span>
        </div>
        <form onSubmit={entrar}>
          <div className="login-form-heading">
            <h2>Iniciar sesión</h2>
            <p>Usa el correo y la contraseña de tu cuenta.</p>
          </div>
          <div className="f">
            <label htmlFor="lg-email">Correo o usuario</label>
            <input id="lg-email" type="text" inputMode="email" autoComplete="username" autoFocus value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="f">
            <label htmlFor="lg-pass">Contraseña</label>
            <div className="pass-field">
              <input id="lg-pass" type={verPass ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" className="pass-toggle" aria-pressed={verPass} onClick={() => setVerPass(v => !v)}>
                {verPass ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </div>
          {err && <div className="err">{err}</div>}
          <button className="btn primary login-submit" disabled={enviando}>{enviando ? 'Verificando…' : 'Entrar al consultorio'}</button>
          <p className="login-help">¿Necesitas acceso? Solicítalo al administrador del consultorio.</p>
        </form>
      </main>
      <p className="login-foot">Uso interno del consultorio</p>
    </div>
  );
}
