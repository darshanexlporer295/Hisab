import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/SignInScreen';
import { Workspace } from './components/Workspace';

function AppShell() {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-xl font-bold tracking-tight text-slate-900">Hisab</p>
          <p className="mt-2 text-sm text-slate-500">Loading your ledger...</p>
        </div>
      </div>
    );
  }

  return user ? <Workspace /> : <SignInScreen />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
