import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { english } from './translations';

type Locale = 'ru' | 'en';
type LocaleSettings = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (message: string) => string;
};

const title = 'RetroSpace — ретроспективы команды';
const LocaleContext = createContext<LocaleSettings>({locale:'ru', setLocale:()=>{}, t:message=>message});

export function LocaleProvider({children}:{children:ReactNode}) {
  const [locale,setLocale] = useState<Locale>(()=>localStorage.getItem('retrospace.locale')==='en'?'en':'ru');
  useEffect(()=>{
    localStorage.setItem('retrospace.locale', locale);
    document.documentElement.lang = locale;
    document.title = locale==='en' ? english[title] : title;
  },[locale]);

  return <LocaleContext.Provider value={{
    locale, setLocale,
    t:message=>locale==='en' && Object.hasOwn(english,message) ? english[message] : message
  }}>{children}</LocaleContext.Provider>;
}

export const useLocale = () => useContext(LocaleContext);
