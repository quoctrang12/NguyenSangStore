import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { backend } from '../data';
import { DEFAULT_SETTINGS, type ShopSettings } from '../data/types';
import { applyPrefs, loadPrefs, savePrefs, type Prefs } from '../lib/prefs';

interface SettingsState {
  shop: ShopSettings;
  saveShop(patch: Partial<ShopSettings>): Promise<void>;
  prefs: Prefs;
  setPrefs(patch: Partial<Prefs>): void;
}

const Ctx = createContext<SettingsState | null>(null);
const ROW_ID = 'main';
const LOCAL_KEY = 'nss-shop';

function cachedShop(): ShopSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') as Partial<ShopSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [shop, setShop] = useState<ShopSettings>(cachedShop);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);

  useEffect(() => {
    backend
      .get('settings', ROW_ID)
      .then((row) => {
        if (row) setShop({ ...DEFAULT_SETTINGS, ...row.data });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(shop));
  }, [shop]);

  // Theo dõi chế độ sáng/tối của máy khi chọn "Tự động"
  useEffect(() => {
    applyPrefs(prefs);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyPrefs(prefs);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [prefs]);

  const saveShop = useCallback(
    async (patch: Partial<ShopSettings>) => {
      const next = { ...shop, ...patch };
      await backend.upsert('settings', { id: ROW_ID, data: next });
      setShop(next);
    },
    [shop],
  );

  const setPrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefsState((p) => {
      const next = { ...p, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ shop, saveShop, prefs, setPrefs }), [shop, saveShop, prefs, setPrefs]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSettings phải nằm trong SettingsProvider');
  return ctx;
}
