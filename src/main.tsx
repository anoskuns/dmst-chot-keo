import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AdminRouter } from './components/admin/AdminRouter.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AdminAuthProvider } from './contexts/AdminAuthContext.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import { getCurrentPathname, isAdminPath, NAVIGATE_EVENT } from './lib/navigation.ts';
import './index.css';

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
      <AdminAuthProvider>
        <AdminRouter pathname={pathname} />
      </AdminAuthProvider>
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
