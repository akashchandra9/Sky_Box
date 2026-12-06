import { useContext } from "react";
import { Link } from "react-router-dom";
import { UserContext } from "./UserContext";

export function FileActions({ signedIn }) {
  return (
    <div className="file-actions">
      <Link className="action-card" to={signedIn ? "/detail" : "/login"} state={{ next: "/detail" }}>
        <span className="tile-icon" aria-hidden="true">↑</span>
        <div><h2>Upload files</h2><p>Choose files from your device.</p></div>
        <span className="card-arrow" aria-hidden="true">↗</span>
      </Link>
      <Link className="action-card" to={signedIn ? "/down" : "/login"} state={{ next: "/down" }}>
        <span className="tile-icon mint" aria-hidden="true">↓</span>
        <div><h2>Browse files</h2><p>Find, preview and download your files.</p></div>
        <span className="card-arrow" aria-hidden="true">↗</span>
      </Link>
    </div>
  );
}

export default function Updo() {
  const { userInfo, checkingSession } = useContext(UserContext);
  return (
    <section>
      <div className="page-heading">
        <h1>Your workspace</h1>
        {userInfo.email && <p>{userInfo.email}</p>}
        {!userInfo.email && !checkingSession && <p>Sign in to upload and manage your files.</p>}
      </div>
      <FileActions signedIn={Boolean(userInfo.email)} />
    </section>
  );
}
