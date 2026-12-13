import { Cloud, FolderOpen, LogOut, Settings, Trash2 } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { StorageBar } from './StorageBar';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const signOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <Cloud size={26} />
          <span>SUPCloud</span>
        </div>
        <nav className="nav">
          <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
            <FolderOpen size={18} /> Mes fichiers
          </NavLink>
          <NavLink to="/trash" className={({ isActive }) => (isActive ? 'active' : '')}>
            <Trash2 size={18} /> Corbeille
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => (isActive ? 'active' : '')}>
            <Settings size={18} /> Paramètres
          </NavLink>
        </nav>
        {user && <StorageBar storage={user.storage} />}
        <div className="sidebar-user">
          <div className="avatar">{user?.name.charAt(0).toUpperCase()}</div>
          <div className="sidebar-user-info">
            <strong>{user?.name}</strong>
            <span className="muted">{user?.email}</span>
          </div>
          <button className="icon-btn" onClick={signOut} title="Se déconnecter" aria-label="Se déconnecter">
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
