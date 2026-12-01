import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import vi from './vi.json';
import ja from './ja.json';

const STORAGE_KEY = 'smtv.lang';

const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
const initialLng = saved === 'ja' || saved === 'vi' ? saved : 'vi';

i18n.use(initReactI18next).init({
  resources: { vi: { translation: vi }, ja: { translation: ja } },
  lng: initialLng,
  fallbackLng: 'vi',
  interpolation: { escapeValue: false },
});

// Persist the selected language across reloads.
i18n.on('languageChanged', (lng) => {
  if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, lng);
});

export default i18n;
