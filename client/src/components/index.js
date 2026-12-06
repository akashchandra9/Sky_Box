import { useContext } from "react";
import { Link } from "react-router-dom";
import { UserContext } from "./UserContext";
import { FileActions } from "./updo";

export default function Index() {
  const { userInfo } = useContext(UserContext);
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1>Your files.<br /><span>Within reach.</span></h1>
          <p>Upload files from one device and download them from another with Sky Box.</p>
          <div className="actions">
            <Link className="button primary" to={userInfo.email ? "/updo" : "/login"}>
              {userInfo.email ? "Open workspace" : "Get started"} <span aria-hidden="true">↗</span>
            </Link>
            {!userInfo.email && <Link className="button secondary" to="/register">Create account</Link>}
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <span className="orbit orbit-outer" /><span className="orbit orbit-inner" />
          <span className="art-spark spark-one">✦</span><span className="art-spark spark-two">✧</span>
          <span className="art-chip art-up">↑</span><span className="art-chip art-down">↓</span>
          <span className="art-folder"><i /><i /></span>
        </div>
      </section>
      <FileActions signedIn={Boolean(userInfo.email)} />
    </>
  );
}
