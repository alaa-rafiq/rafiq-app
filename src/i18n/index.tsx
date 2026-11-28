import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ar } from "./ar";
import { en } from "./en";

const DICTS = { ar, en };
const KEY = "rafiq.lang";

type Dict = typeof ar;

function lookup(dict: Dict, key: string, params?: Record<string, unknown>): string {
  const val = key.split(".").reduce<any>((acc, part) => (acc ? acc[part] : undefined), dict);
  const str = typeof val === "string" ? val : key;
  return params ? str.replace(/\{(\w+)\}/g, (_, p) => String(params[p] ?? "")) : str;
}

interface LangCtx {
  lang: "ar" | "en";
  dir: "rtl" | "ltr";
  t: (key: string, params?: Record<string, unknown>) => string;
  setLang: (l: "ar" | "en") => void;
}

const Ctx = createContext<LangCtx>({ lang: "ar", dir: "rtl", t: (k) => k, setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<"ar" | "en">(() => (localStorage.getItem(KEY) === "en" ? "en" : "ar"));
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = useCallback((l: "ar" | "en") => {
    setLangState(l);
    localStorage.setItem(KEY, l);
  }, []);

  const value = useMemo(
    () => ({ lang, dir, setLang, t: (key: string, params?: Record<string, unknown>) => lookup(DICTS[lang], key, params) }),
    [lang, dir, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang() {
  return useContext(Ctx);
}
