import type { Locale } from "@/lib/i18n";
import ptBR from "./pt-BR";
import en from "./en";
import es from "./es";
import type { SiteCopy } from "./types";

export const messages: Record<Locale, SiteCopy> = {
  "pt-BR": ptBR,
  en,
  es,
};

export function getMessages(locale: Locale): SiteCopy {
  return messages[locale];
}
