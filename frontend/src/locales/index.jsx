import React, { useState } from "react";
import { en } from "./en";
import { hi } from "./hi";
import { kn } from "./kn";
import { LocaleContext } from "./localeContext";

const translations = { en, hi, kn };

export function LocaleProvider({ children }) {
  const [lang, setLang] = useState("en");

  const t = (key) => {
    return translations[lang]?.[key] || translations.en?.[key] || key;
  };

  return (
    <LocaleContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LocaleContext.Provider>
  );
}
