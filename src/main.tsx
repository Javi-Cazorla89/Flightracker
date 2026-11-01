import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './lucent/tokens.css';
import './lucent/bundle.css';
import './app.css';
import { Lucent, type LucentTheme } from './lucent';
import { load } from './lib/storage';
import { App } from './App';

Lucent().init({ theme: load<LucentTheme>('ft.theme', 'auto'), adaptive: true });

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
