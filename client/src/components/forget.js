import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { api } from "./UserContext";
import { toast } from "react-toastify";

export default function Forget() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [codeSent, setCodeSent] = useState(false);

  async function submit(event) {
    event.preventDefault();
    try {
      if (codeSent) {
        const otp = new FormData(event.currentTarget).get("otp");
        const { data } = await axios.post(api + "/api/otp", { otp }, { withCredentials: true });
        if (data === "correct") navigate("/pass", { state: { username } });
        else toast.error(data);
      } else {
        const { data } = await axios.post(api + "/api/forget", { username }, { withCredentials: true });
        if (data === "no") toast.error("Check your username.");
        else {
          setCodeSent(true);
          toast.info("Verification code sent to " + data);
        }
      }
    } catch {
      toast.error("Could not complete your request. Please try again.");
    }
  }

  return (
    <section className="panel auth">
      <h1>Reset password</h1>
      <form onSubmit={submit}>
        <label>Username<input value={username} onChange={event => setUsername(event.target.value)}
          autoComplete="username" readOnly={codeSent} required /></label>
        {codeSent && <label>Verification code<input name="otp" inputMode="numeric"
          autoComplete="one-time-code" required /></label>}
        <button className="button primary">{codeSent ? "Verify code" : "Send code"}</button>
      </form>
      <p className="auth-footer"><Link to="/login">Back to sign in</Link></p>
    </section>
  );
}
