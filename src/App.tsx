import { Navigate, Route, Routes } from 'react-router';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Shell } from './components/Shell';
import { AuthProvider } from './auth/AuthProvider';
import { AuthScreen } from './auth/AuthScreen';
import { AuthCallback } from './auth/AuthCallback';
import { useEffect } from 'react';
import { authenticationAllowed } from './lib/deployment';
import { callbackRoute, scrubCallbackUrl } from './lib/callbackRoute';
import { Feedback } from './auth/Feedback';
import { LoginForm } from './auth/LoginForm';

export default function App({ client }: { client?: SupabaseClient }) {
  const allowed = authenticationAllowed();
  useEffect(() => {
    if (!client || !allowed) scrubCallbackUrl();
  }, [client, allowed]);
  if (!client || !allowed) {
    return (
      <LoginForm>
        <Feedback message={allowed ? 'configuration' : 'previewAuthentication'} />
      </LoginForm>
    );
  }
  return (
    <AuthProvider client={client}>
      <Routes>
        <Route path="/" element={<AuthScreen />} />
        <Route
          {...callbackRoute}
          element={
            <Shell>
              <AuthCallback />
            </Shell>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
