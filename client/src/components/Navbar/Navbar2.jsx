import { useContext, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { api, UserContext } from "../UserContext";

export default function Navbar() {
  const { userInfo, setUserInfo } = useContext(UserContext);
  const [signingOut, setSigningOut] = useState(false);
  const navigate = useNavigate();

  async function logout() {
    setSigningOut(true);
    try {
      const response = await fetch(api + "/logout", { credentials: "include", method: "POST" });
      if (!response.ok) throw new Error();
      setUserInfo({});
      navigate("/login");
    } catch {
      toast.error("Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="site-header">
      <nav className="nav-inner" aria-label="Main navigation">
        <Link className="brand" to="/"><span className="brand-mark" aria-hidden="true" />Sky Box</Link>
        <div className="nav-links">
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/updo">Workspace</NavLink>
        </div>
        {userInfo.email
          ? <button className="button secondary nav-action" onClick={logout} disabled={signingOut}>Sign out</button>
          : <NavLink className="button secondary nav-action" to="/login">Sign in</NavLink>}
      </nav>
    </header>
  );
}
