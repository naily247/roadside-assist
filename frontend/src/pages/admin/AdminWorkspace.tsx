import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Building2, ClipboardList, LayoutDashboard, LogOut,
  Route as RouteIcon, ShieldCheck,
} from 'lucide-react';
import { message } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Loading, Notice } from '../../components/ui';
import AdminBookings from './bookings/AdminBookings';
import AdminOverview from './overview/AdminOverview';
import type { Section } from './types';
import './admin.css';

const ProviderManagement = lazy(() => import('./providers/ProviderManagement'));

const sections = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'vendors', label: 'Service providers', Icon: Building2 },
  { id: 'bookings', label: 'Bookings', Icon: ClipboardList },
  { id: 'activity', label: 'Audit activity', Icon: ShieldCheck },
] as const;
export default function AdminWorkspace() {
  const { user, logout } = useAuth();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const section = sections.find((item) => item.id === params.get('section'))?.id ?? 'overview';
  const open = (next: Section, providerView?: 'pending') => setParams(next === 'overview' ? {} : { section: next, ...(providerView ? { view: providerView, sort: 'oldest' } : {}) });
  async function signOut() {
    setSigningOut(true);
    setError('');
    try { await logout(); navigate('/login', { replace: true }); }
    catch (error) { setError(message(error)); }
    finally { setSigningOut(false); }
  }
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link to="/admin" className="admin-brand"><span><RouteIcon size={24} /></span><div>roadside<i>.</i><small>ASSIST / ADMIN</small></div></Link>
        <nav aria-label="Administration">
          {sections.map(({ id, label, Icon }) => (
            <button key={id} className={section === id ? 'selected' : ''} aria-current={section === id ? 'page' : undefined} onClick={() => open(id)}>
              <Icon size={19} /> {label}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <Link to="/">Public website <ArrowRight size={15} /></Link>
          <button disabled={signingOut} onClick={() => void signOut()}><LogOut size={18} /> Sign out</button>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <span className="admin-preview"><span /> Development preview</span>
          <div className="admin-user"><span>{user?.name ?? 'Administrator'}</span><small>Administrator</small></div>
        </header>
        <div className="admin-content">
          <Notice error>{error}</Notice>
          {section === 'vendors' ? <Suspense fallback={<Loading />}><ProviderManagement /></Suspense>
            : section === 'bookings' ? <AdminBookings />
            : <AdminOverview key={section} section={section} navigate={open} />}
        </div>
      </main>
    </div>
  );
}
