import { Link, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/customer/Home';
import Track from './pages/customer/Track';
import Login from './pages/auth/Login';
import Register from './pages/vendor/Register';
import Vendor from './pages/vendor/Vendor';
import AdminWorkspace from './pages/admin/AdminWorkspace';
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
      <Route path="admin" element={<Protected role="ADMIN"><AdminWorkspace /></Protected>} />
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
