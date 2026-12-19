import { useAuthStore } from '../store/authStore.js';

export function useAuth() {
  return useAuthStore((state) => ({
    user: state.user,
    token: state.token,
    login: state.login,
    register: state.register,
    logout: state.logout
  }));
}
