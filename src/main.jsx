import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { Christmas } from './components/Christmas';
import './index.css';
import './lib/theme';
import { AuthProvider } from './lib/auth';
import { pageLoaders } from './lib/pageLoaders';
import { ToastProvider } from './lib/toast';

// Opened straight on the work tracker: its code starts downloading now, next
// to the sign-in check, instead of after it.
if (/\/work\/?$/.test(window.location.pathname)) pageLoaders.WorkTracker().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      refetchOnWindowFocus: true,
      retry: (count, error) => count < 2 && (error?.status === 0 || error?.status >= 500),
    },
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <App />
            <Christmas />
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
