import { useState, type FormEvent } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { message } from '../../lib/api';
import { Notice } from '../../components/ui';
export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  if (user) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/vendor'} replace />;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(email, password);
      nav(u.role === 'ADMIN' ? '/admin' : '/vendor');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="container section auth-layout">
      <div className="auth-intro">
        <LockKeyhole size={36} />
        <h1>
          Manage assistance
          <br />
          with confidence.
        </h1>
        <p>
          Staff and provider access only. Customers can request help directly, with no account
          required.
        </p>
        <Link to="/" className="light-link">
          Need roadside assistance? <ArrowRight size={17} />
        </Link>
      </div>
      <form className="panel auth-form stack" onSubmit={submit}>
        <h2>Sign in</h2>
        <p className="muted">Use your registered staff or provider account.</p>
        <label>
          Email address
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            minLength={12}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <Notice error>{error}</Notice>
        <button className="button primary full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={18} />
        </button>
        <p className="muted">
          New service provider? <Link to="/providers/join">Apply to join</Link>
        </p>
      </form>
    </section>
  );
}
