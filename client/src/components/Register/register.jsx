import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "../UserContext";

export default function Register() {
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const account = Object.fromEntries(new FormData(form));
    setSubmitting(true);
    try {
      const response = await fetch(api + "/register", {
        method: "POST",
        body: JSON.stringify(account),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) throw new Error();
      toast.success("Account created. You can now sign in.");
      form.reset();
    } catch {
      toast.error("Could not create your account. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel auth">
      <h1>Create an account</h1>
      <form onSubmit={submit}>
        <label>Full name<input name="fullname" autoComplete="name" required /></label>
        <label>Username<input name="username" autoComplete="username" required /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="new-password" required /></label>
        <button className="button primary" disabled={submitting}>{submitting ? "Creating account…" : "Create account"}</button>
      </form>
      <p className="auth-footer">Already registered? <Link to="/login">Sign in</Link></p>
    </section>
  );
}
