import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../store/authStore.js';
import StateMessage from './StateMessage.jsx';

export default function ProtectedRoute() {
  const { user, authChecked, loadingMe, sessionError, loadMe } = useAuthStore();

  if (!authChecked || loadingMe) {
    return <StateMessage loading>Checking your session…</StateMessage>;
  }
  if (sessionError) {
    return (
      <StateMessage
        error={sessionError}
        actionLabel="Retry"
        onAction={loadMe}
      />
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
