import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import { getCurrentPathname, isAdminPath, NAVIGATE_EVENT } from './lib/navigation.ts';
import './index.css';

// Lazy-load the entire Admin bundle so regular users never download admin code
const AdminApp = lazy(async () => {
  const [{ AdminAuthProvider }, { AdminRouter }] = await Promise.all([
    import('./contexts/AdminAuthContext.tsx'),
    import('./components/admin/AdminRouter.tsx'),
  ]);
  return {
    default: function LazyAdminApp({ pathname }: { pathname: string }) {
      return (
        <AdminAuthProvider>
          <AdminRouter pathname={pathname} />
        </AdminAuthProvider>
      );
    },
  };
});

function RootApp() {
  const [pathname, setPathname] = useState<string>(() => getCurrentPathname());

  useEffect(() => {
    const syncPath = () => setPathname(getCurrentPathname());
    window.addEventListener('popstate', syncPath);
    window.addEventListener(NAVIGATE_EVENT, syncPath);
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener(NAVIGATE_EVENT, syncPath);
    };
  }, []);

  if (isAdminPath(pathname)) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
            Đang tải trang quản trị...
          </div>
        }
      >
        <AdminApp pathname={pathname} />
      </Suspense>
    );
  }

  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <RootApp />
  </ErrorBoundary>
);
