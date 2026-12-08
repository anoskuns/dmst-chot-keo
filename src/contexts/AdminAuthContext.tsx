import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { formatSupabaseError, getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { AdminProfile, AdminRole } from '../types/admin';

export type AdminAuthStatus =
  | 'unconfigured'
  | 'loading'
  | 'unauthenticated'
  | 'unauthorized'
  | 'authorized';

interface AdminAuthContextValue {
  status: AdminAuthStatus;
  session: Session | null;
  adminProfile: AdminProfile | null;
  role: AdminRole | null;
  canEdit: boolean;
  isSuperAdmin: boolean;
  authError: string;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AdminAuthStatus>(() =>
    isSupabaseConfigured ? 'loading' : 'unconfigured'
  );
  const [session, setSession] = useState<Session | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);
  const [authError, setAuthError] = useState<string>('');

  const loadAdminProfile = useCallback(async (nextSession: Session | null) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setStatus('unconfigured');
      setSession(null);
      setAdminProfile(null);
      return;
    }

    if (!nextSession?.user) {
      setSession(null);
      setAdminProfile(null);
      setStatus('unauthenticated');
      return;
    }

    setSession(nextSession);
    setStatus('loading');
    setAuthError('');

    try {
      // Strictly fetch role from public.admin_profiles (never from user_metadata)
      const { data, error } = await supabase
        .from('admin_profiles')
        .select('user_id, email, display_name, role, is_active, created_at, updated_at')
        .eq('user_id', nextSession.user.id)
        .maybeSingle();

      if (error) {
        setAdminProfile(null);
        setAuthError(formatSupabaseError(error, 'Không thể xác minh quyền quản trị.'));
        setStatus('unauthorized');
        return;
      }

      if (
        !data ||
        !data.is_active ||
        (data.role !== 'super_admin' && data.role !== 'editor' && data.role !== 'viewer')
      ) {
        setAdminProfile((data as AdminProfile | null) ?? null);
        setStatus('unauthorized');
        return;
      }

      setAdminProfile(data as AdminProfile);
      setStatus('authorized');
    } catch (err) {
      setAdminProfile(null);
      setAuthError(formatSupabaseError(err, 'Lỗi kết nối khi kiểm tra quyền truy cập.'));
      setStatus('unauthorized');
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setStatus('unconfigured');
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        void loadAdminProfile(data.session ?? null);
      })
      .catch(() => {
        if (!active) return;
        setStatus('unauthenticated');
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      void loadAdminProfile(nextSession ?? null);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadAdminProfile]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          ok: false,
          error: 'Chưa cấu hình biến môi trường VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY.',
        };
      }

      setAuthError('');
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        const message = formatSupabaseError(error, 'Đăng nhập thất bại.');
        setAuthError(message);
        return { ok: false, error: message };
      }

      await loadAdminProfile(data.session ?? null);
      return { ok: true };
    },
    [loadAdminProfile]
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setAdminProfile(null);
    setAuthError('');
    setStatus(isSupabaseConfigured ? 'unauthenticated' : 'unconfigured');
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadAdminProfile(session);
  }, [loadAdminProfile, session]);

  const role: AdminRole | null =
    status === 'authorized' && adminProfile ? adminProfile.role : null;

  const value = useMemo<AdminAuthContextValue>(
    () => ({
      status,
      session,
      adminProfile,
      role,
      canEdit: role === 'super_admin' || role === 'editor',
      isSuperAdmin: role === 'super_admin',
      authError,
      signIn,
      signOut,
      refreshProfile,
    }),
    [status, session, adminProfile, role, authError, signIn, signOut, refreshProfile]
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  }
  return ctx;
}
