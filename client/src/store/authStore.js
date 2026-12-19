import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { api, setApiAuthHandlers } from '../services/api.js';

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      authChecked: false,
      loadingMe: false,
      sessionError: '',

      login: async (credentials) => {
        const result = await api.post('auth/login', credentials);
        set({
          user: result.user,
          token: result.token,
          authChecked: true,
          sessionError: ''
        });
        return result.user;
      },

      register: async (details) => {
        const result = await api.post('auth/register', details);
        set({
          user: result.user,
          token: result.token,
          authChecked: true,
          sessionError: ''
        });
        return result.user;
      },

      logout: () => set({
        user: null,
        token: null,
        authChecked: true,
        loadingMe: false,
        sessionError: ''
      }),

      loadMe: async () => {
        if (get().loadingMe) {
          return;
        }
        if (!get().token) {
          set({ user: null, authChecked: true, sessionError: '' });
          return;
        }

        set({ loadingMe: true, sessionError: '' });
        try {
          const result = await api.get('auth/me');
          set({ user: result.user, authChecked: true });
        } catch (error) {
          if (error.status === 401) {
            set({
              user: null,
              token: null,
              sessionError: '',
              authChecked: true
            });
          } else {
            set({ sessionError: error.message, authChecked: true });
          }
        } finally {
          set({ loadingMe: false });
        }
      }
    }),
    {
      name: 'warroom-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ token: state.token })
    }
  )
);

setApiAuthHandlers({
  token: () => useAuthStore.getState().token,
  unauthorized: () => useAuthStore.getState().logout()
});
