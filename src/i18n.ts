import { useSyncExternalStore } from 'react';
import dictionary from './ui/translations.json';

export const languages = { vi: 'Tiếng Việt', en: 'English', ko: '한국어' } as const;
export type Language = keyof typeof languages;
let lang: Language = 'vi';
try {
  const stored = localStorage.getItem('sansa-language');
  if (stored && Object.hasOwn(languages, stored)) lang = stored as Language;
} catch {
  /* The session can still select a language. */
}
if (typeof document !== 'undefined') document.documentElement.lang = lang;
const listeners = new Set<() => void>();
export function setLanguage(value: Language) {
  lang = value;
  document.documentElement.lang = value;
  try {
    localStorage.setItem('sansa-language', value);
  } catch {
    /* Session only. */
  }
  listeners.forEach((listener) => listener());
}
export function t(vi: string, en: string, ko: string) {
  return lang === 'en' ? en : lang === 'ko' ? ko : vi;
}
export function tr(vi: string, ...values: unknown[]) {
  const entry = (dictionary as Record<string, string[]>)[vi];
  const pattern = entry ? t(vi, entry[0], entry[1]) : vi;
  return pattern.replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)] ?? ''));
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export function useLocale() {
  return { lang: useSyncExternalStore(subscribe, () => lang), t };
}
