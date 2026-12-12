import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Language = "zh" | "en";
type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (chinese: string, english: string) => string;
};

const LanguageContext = createContext<LanguageContextValue>({
  language: "zh",
  setLanguage: () => {},
  t: (chinese) => chinese,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("zh");
  // 服务端和首屏一律中文，水合后再恢复上次选择，避免水合不一致
  useEffect(() => {
    if (localStorage.getItem("mealsafe-lang") === "en") setLanguage("en");
  }, []);
  useEffect(() => {
    localStorage.setItem("mealsafe-lang", language);
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  }, [language]);
  return (
    <LanguageContext.Provider value={{ language, setLanguage, t: (chinese, english) => language === "zh" ? chinese : english }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);

export function LanguageSwitch() {
  const { language, setLanguage } = useLanguage();
  return (
    <div role="group" aria-label="语言 / Language" className="inline-flex shrink-0 items-center rounded-full border border-border bg-card/70 p-0.5 text-xs">
      {(["zh", "en"] as const).map((value) => (
        <button key={value} type="button" lang={value === "zh" ? "zh-CN" : "en"} aria-pressed={language === value}
          onClick={() => setLanguage(value)}
          className={`h-8 rounded-full px-2.5 font-medium focus-visible:outline-2 focus-visible:outline-ring ${language === value ? "bg-accent text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
          {value === "zh" ? "中文" : "EN"}
        </button>
      ))}
    </div>
  );
}