import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore.js';

export default function AppLayout() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/incidents" aria-label="WarRoom home">
          <span className="brand-mark">W</span>
          <span>WarRoom</span>
        </Link>
        <div className="account">
          <span className="account-name">{user?.name}</span>
          <button className="button button-quiet" type="button" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
