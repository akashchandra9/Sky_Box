import { createContext, useEffect, useState } from "react";

const originalApi = process.env.React_App_Host_Api || "";
export const fastApi = process.env.REACT_APP_FASTAPI_URL || "";
export const backend = fastApi && localStorage.getItem("skybox.backend") === "fastapi"
  ? "fastapi" : "original";
export const api = (backend === "fastapi" ? fastApi : originalApi).replace(/\/+$/, "");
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
