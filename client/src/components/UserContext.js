import { createContext, useEffect, useState } from "react";

const originalApi = process.env.React_App_Host_Api || "";
export const fastApi = process.env.REACT_APP_FASTAPI_URL || "";
const clientOrigin = process.env.REACT_APP_CLIENT_ORIGIN;
const onFastApi = Boolean(fastApi && new URL(fastApi, window.location.href).origin === window.location.origin);
const onHostedClient = window.location.origin === clientOrigin;

// Each origin has its own storage. Clear the previous selection when returning.
if (onHostedClient && window.location.search === "?backend=original") {
  localStorage.setItem("skybox.backend", "original");
  window.history.replaceState(null, "", "/");
}

export const backend = onFastApi || (fastApi && localStorage.getItem("skybox.backend") === "fastapi")
  ? "fastapi" : "original";
export const api = (backend === "fastapi" ? fastApi : originalApi).replace(/\/+$/, "");
export const hostedWorkspace = onHostedClient && backend === "fastapi"
  ? new URL(fastApi).origin + window.location.pathname + window.location.search + window.location.hash
  : null;

export function selectBackend(next) {
  localStorage.setItem("skybox.backend", next);
  if (next === "original" && onFastApi && clientOrigin) {
    window.location.assign(clientOrigin + "/?backend=original");
  } else {
    window.location.assign(next === "fastapi" && onHostedClient ? fastApi : "/");
  }
}

export const UserContext = createContext({});

export function UserContextProvider({ children }) {
  const [userInfo, setUserInfo] = useState({});
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(api + "/profile", { credentials: "include", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(profile => {
        if (profile?.email) setUserInfo(current => current.email ? current : profile);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setCheckingSession(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <UserContext.Provider value={{ userInfo, setUserInfo, checkingSession }}>
      {children}
    </UserContext.Provider>
  );
}
