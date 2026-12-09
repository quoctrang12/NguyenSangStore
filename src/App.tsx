import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { BottomNav } from './components/BottomNav';
import { SyncBanner } from './components/SyncBanner';
import { supabase } from './lib/supabase';
import { CartPage } from './pages/CartPage';
import { CustomerPage } from './pages/CustomerPage';
import { DebtsPage } from './pages/DebtsPage';
import { LoginPage } from './pages/LoginPage';
import { OrderPage } from './pages/OrderPage';
import { ProductFormPage } from './pages/ProductFormPage';
import { ProductsPage } from './pages/ProductsPage';
import { ReportPage } from './pages/ReportPage';
import { SettingsPage } from './pages/SettingsPage';
import { CartProvider } from './state/cart';
import { DebtsProvider } from './state/debts';
import { ProductsProvider } from './state/products';
import { SettingsProvider } from './state/settings';
import { SyncProvider } from './state/sync';
import { ToastProvider } from './state/toast';

/** Có Supabase thì bắt đăng nhập; không có thì vào thẳng (lưu trên máy). */
function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export default function App() {
  const session = useSession();

  if (supabase && session === undefined) return <div className="splash">Đang tải…</div>;
  if (supabase && !session) return <LoginPage />;

  return (
    <BrowserRouter>
      <ToastProvider>
        <SettingsProvider key={`s-${session?.user.id ?? 'local'}`}>
          <ProductsProvider key={session?.user.id ?? 'local'}>
            <DebtsProvider>
              <SyncProvider>
                <CartProvider>
                  <SyncBanner />
                  <Routes>
                    <Route path="/" element={<ProductsPage />} />
                    <Route path="/them" element={<ProductFormPage key="new" />} />
                    <Route path="/sua/:id" element={<ProductFormPage />} />
                    <Route path="/gio-hang" element={<CartPage />} />
                    <Route path="/so-no" element={<DebtsPage />} />
                    <Route path="/so-no/:id" element={<CustomerPage />} />
                    <Route path="/bao-cao" element={<ReportPage />} />
                    <Route path="/don/:id" element={<OrderPage />} />
                    <Route path="/cai-dat" element={<SettingsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                  <BottomNav />
                </CartProvider>
              </SyncProvider>
            </DebtsProvider>
          </ProductsProvider>
        </SettingsProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
