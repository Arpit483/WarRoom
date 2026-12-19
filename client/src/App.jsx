import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import IncidentRoom from './pages/IncidentRoom.jsx';
import Incidents from './pages/Incidents.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import { useAuthStore } from './store/authStore.js';

export default function App() {
  useEffect(() => {
    useAuthStore.getState().loadMe();
  }, []);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/incidents" element={<Incidents />} />
          <Route path="/incidents/:id" element={<IncidentRoom />} />
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/incidents" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
