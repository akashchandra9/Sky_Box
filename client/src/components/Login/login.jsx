import { useContext, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { api, UserContext } from "../UserContext";

export default function Login() {
  const { setUserInfo } = useContext(UserContext);
  const navigate = useNavigate();
  const { state } = useLocation();
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(event.currentTarget));
    setSubmitting(true);
    try {
      const response = await fetch(api + "/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (!response.ok) {
        toast.error(response.status >= 500 ? "Could not sign in. Please try again." : "Check your email and password.");
        return;
      }
      setUserInfo(await response.json());
      navigate(["/detail", "/down"].includes(state?.next) ? state.next : "/updo", { replace: true });
    } catch {
      toast.error("Could not sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel auth">
      <h1>Sign in</h1>
      <p className="muted">Open your Sky Box workspace.</p>
      <form onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="button primary" disabled={submitting}>{submitting ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="auth-footer">New to Sky Box? <Link to="/register">Create an account</Link></p>
    </section>
  );
}
