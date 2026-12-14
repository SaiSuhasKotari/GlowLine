import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';

export default function Auth() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (mode === 'login') await api.login({ email, password });
      else await api.register({ email, password });
      navigate('/', { replace: true });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#0b0a10', color: '#f5f1fa', fontFamily: 'Inter, system-ui, sans-serif' }}>
    <section style={{ width: 'min(440px, 100%)', padding: 32, border: '1px solid #292631', borderRadius: 24, background: '#15131b', boxShadow: '0 24px 100px #0008' }}>
      <Link to="/" style={{ color: '#b6a6ff', textDecoration: 'none' }}>← GlowLine Studio</Link>
      <p style={{ color: '#9b8ae7', letterSpacing: '.16em', fontSize: 11, marginTop: 28 }}>SECURE WORKSPACE</p>
      <h1 style={{ fontSize: 32, margin: '8px 0' }}>{mode === 'login' ? 'Welcome back.' : 'Create your workspace.'}</h1>
      <p style={{ color: '#aaa5b5', lineHeight: 1.6 }}>Your projects and presets stay scoped to your account.</p>
      {error && <p role="alert" style={{ color: '#ff9caa', background: '#3a2029', padding: 12, borderRadius: 10 }}>{error}</p>}
      <form onSubmit={submit} style={{ display: 'grid', gap: 14, marginTop: 24 }}>
        <label>Email<input type="email" required maxLength="254" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} style={fieldStyle} /></label>
        <label>Password<input type="password" required minLength="10" maxLength="128" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} style={fieldStyle} /><small style={{ display: 'block', color: '#8e8997', marginTop: 6 }}>At least 10 characters.</small></label>
        <button disabled={busy} style={buttonStyle}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
      <p style={{ color: '#aaa5b5', marginTop: 20 }}>{mode === 'login' ? 'New to GlowLine?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }} style={{ color: '#c2b4ff', border: 0, background: 'none', cursor: 'pointer' }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
    </section>
  </main>;
}

const fieldStyle = { display: 'block', boxSizing: 'border-box', width: '100%', padding: 12, marginTop: 7, color: '#fff', background: '#0d0c12', border: '1px solid #373340', borderRadius: 10 };
const buttonStyle = { padding: 13, color: '#100d18', fontWeight: 700, background: '#c0adff', border: 0, borderRadius: 10, cursor: 'pointer' };
