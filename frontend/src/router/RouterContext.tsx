import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type RouteName = "home" | "workbench" | "library" | "video";

export interface ParsedRoute {
  path: string;
  routeName: RouteName;
  videoId?: string;
}

function parseLocation(pathname: string): ParsedRoute {
  const clean = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  if (clean === "/workbench") {
    return { path: "/workbench", routeName: "workbench" };
  }
  if (clean === "/library") {
    return { path: "/library", routeName: "library" };
  }
  if (clean.startsWith("/video/")) {
    const rawId = clean.slice("/video/".length);
    if (rawId) {
      return {
        path: clean,
        routeName: "video",
        videoId: decodeURIComponent(rawId),
      };
    }
  }
  return { path: "/", routeName: "home" };
}

interface RouterContextValue extends ParsedRoute {
  navigate: (to: string) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.pathname : "/",
  );

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const next = to.startsWith("/") ? to : `/${to}`;
    if (window.location.pathname !== next) {
      window.history.pushState(null, "", next);
      setPath(next);
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const value = useMemo<RouterContextValue>(() => {
    return {
      ...parseLocation(path),
      navigate,
    };
  }, [path, navigate]);

  return (
    <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error("useRouter 必须在 RouterProvider 内部使用");
  }
  return ctx;
}
