import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowDownRight, LogOut, Menu, X, Route, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { message } from '../lib/api';
import { Notice } from './ui';
export function Brand() {
  return (
    <Link className="brand" to="/">
      <span className="brand-symbol">
        <Route size={26} strokeWidth={2.5} />
      </span>
      <span>
        roadside<span className="brand-accent">.</span>
        <small>ASSIST</small>
      </span>
    </Link>
  );
}
export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <div className="demo-strip">
        <span className="demo-dot" /> Development preview · Synthetic providers and bookings only
      </div>
      <header className="site-header">
        <div className="header-inner">
          <Brand />
          <button
            className="mobile-menu icon-button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <nav className={open ? 'nav open' : 'nav'} onClick={() => setOpen(false)}>
            <NavLink to="/" end>
              Get assistance
            </NavLink>
            <NavLink to="/track">Track request</NavLink>
            {user ? (
              <>
                <NavLink to={user.role === 'ADMIN' ? '/admin' : '/vendor'}>My workspace</NavLink>
                <button
                  className="nav-signout"
                  onClick={async () => {
                    try {
                      await logout();
                      nav('/');
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                >
                  <LogOut size={16} /> Sign out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/providers/join">
                  <Wrench size={16} /> Join as provider
                </NavLink>
                <Link className="button small secondary" to="/login">
                  Staff sign in <ArrowDownRight size={17} />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      {error && (
        <div className="container">
          <Notice error>{error}</Notice>
        </div>
      )}
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <Brand />
          <span>Vehicle breakdown assistance · Local demonstration</span>
          <Link to="/providers/join">Provider registration</Link>
        </div>
      </footer>
    </>
  );
}
