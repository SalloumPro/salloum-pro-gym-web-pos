"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type HeaderState = {
  title: string;
  description?: string;
};

type HeaderSetterContextValue = {
  setHeader: (next: HeaderState) => void;
};

export const AppHeaderStateContext = createContext<HeaderState | null>(null);
export const AppHeaderSetterContext = createContext<HeaderSetterContextValue | null>(null);

export function AppHeaderProvider({ children }: { children: ReactNode }) {
  const [header, setHeaderState] = useState<HeaderState>({
    title: "",
    description: undefined,
  });

  const setHeader = useCallback((next: HeaderState) => {
    setHeaderState((prev) => {
      if (prev.title === next.title && prev.description === next.description) {
        return prev;
      }
      return {
        title: next.title,
        description: next.description,
      };
    });
  }, []);

  const setterValue = useMemo(() => ({ setHeader }), [setHeader]);

  return (
    <AppHeaderSetterContext.Provider value={setterValue}>
      <AppHeaderStateContext.Provider value={header}>{children}</AppHeaderStateContext.Provider>
    </AppHeaderSetterContext.Provider>
  );
}

export function useAppHeader() {
  const state = useContext(AppHeaderStateContext);
  const setter = useContext(AppHeaderSetterContext);
  if (!state || !setter) {
    throw new Error("useAppHeader must be used within AppHeaderProvider");
  }
  return { ...state, setHeader: setter.setHeader };
}

export function useOptionalAppHeaderSetter() {
  return useContext(AppHeaderSetterContext);
}
