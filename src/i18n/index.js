import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { detectLang } from '../routes/routeConfig.js';

export const ENGLISH_TRANSLATION_READY = true;

const language = typeof window !== 'undefined' ? detectLang(window.location.pathname) : 'fr';

async function loadMessages(lang) {
  const mod = lang === 'en' ? await import('./en.js') : await import('./fr.js');
  return mod.default;
}

export const i18nReady = loadMessages(language).then(messages =>
  i18next.use(initReactI18next).init({
    resources: {
      [language]: { translation: messages }
    },
    lng: language,
    fallbackLng: language,
    supportedLngs: ['en', 'fr'],
    keySeparator: false,
    returnEmptyString: false,
    interpolation: { escapeValue: false }
  })
);

export default i18next;
