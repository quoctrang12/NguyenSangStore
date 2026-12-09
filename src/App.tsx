import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { BottomNav } from './components/BottomNav';
import { supabase } from './lib/supabase';
import { CartPage } from './pages/CartPage';
import { LoginPage } from './pages/LoginPage';
import { ProductFormPage } from './pages/ProductFormPage';
import { ProductsPage } from './pages/ProductsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CartProvider } from './state/cart';
import { ProductsProvider } from './state/products';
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
        <ProductsProvider key={session?.user.id ?? 'local'}>
          <CartProvider>
            <Routes>
              <Route path="/" element={<ProductsPage />} />
              <Route path="/them" element={<ProductFormPage key="new" />} />
              <Route path="/sua/:id" element={<ProductFormPage />} />
              <Route path="/gio-hang" element={<CartPage />} />
              <Route path="/cai-dat" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <BottomNav />
          </CartProvider>
        </ProductsProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
