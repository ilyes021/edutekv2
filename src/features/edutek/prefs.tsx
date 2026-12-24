import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Moon, Sun } from "lucide-react";
import "./i18n";

export function useTr() {
  const { i18n } = useTranslation();
  return (fr: string, en: string) => (i18n.language === "en" ? en : fr);
}

export function Prefs() {
  const { i18n } = useTranslation();
  const tr = useTr();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const lang = localStorage.getItem("edutek-lang");
    if (lang) void i18n.changeLanguage(lang);
    const theme = localStorage.getItem("edutek-theme");
    const d = theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
  }, [i18n]);

  function toggle() {
    setDark(!dark);
    document.documentElement.classList.toggle("dark", !dark);
    localStorage.setItem("edutek-theme", dark ? "light" : "dark");
  }

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label={tr("Langue", "Language")}
        className="rounded-md border bg-card p-1 text-xs"
        value={i18n.language}
        onChange={(e) => {
          localStorage.setItem("edutek-lang", e.target.value);
          document.documentElement.lang = e.target.value;
          void i18n.changeLanguage(e.target.value);
        }}
      >
        <option value="fr">FR</option>
        <option value="en">EN</option>
      </select>
      <button
        type="button"
        onClick={toggle}
        className="rounded-md border p-1.5"
        aria-label={dark ? tr("Mode clair", "Light mode") : tr("Mode sombre", "Dark mode")}
      >
        {dark ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    </div>
  );
}
