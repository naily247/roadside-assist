import { Link, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import Track from './pages/Track';
import Login from './pages/Login';
import Register from './pages/Register';
import Vendor from './pages/Vendor';
import Admin from './pages/Admin';
import { useAuth } from './lib/auth';
import { Loading } from './components/ui';
import type { ReactNode } from 'react';
import type { Role } from './lib/types';
function Protected({ role, children }: { role: Role; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="container section">
        <Loading />
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role)
    return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/vendor'} replace />;
  return children;
}
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="track" element={<Track />} />
        <Route path="login" element={<Login />} />
        <Route path="providers/join" element={<Register />} />
        <Route
          path="vendor"
          element={
            <Protected role="VENDOR">
              <Vendor />
            </Protected>
          }
        />
        <Route
          path="admin"
          element={
            <Protected role="ADMIN">
              <Admin />
            </Protected>
          }
        />
        <Route
          path="*"
          element={
            <div className="container section">
              <h1>Page not found</h1>
              <Link to="/">Return home</Link>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
