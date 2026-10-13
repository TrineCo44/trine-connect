import { useTranslation as useReactTranslation } from "react-i18next";
import { useHydrated } from "@tanstack/react-router";

/** Match SSR's English until the route has hydrated, then use the selected language. */
export function useTranslation() {
  const translation = useReactTranslation();
  const hydrated = useHydrated();
  return {
    ...translation,
    t: hydrated ? translation.t : translation.i18n.getFixedT("en"),
  };
}