import { Navigate, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { api } from "./UserContext";
import { toast } from "react-toastify";

export default function Pass() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const username = state?.username;
  if (!username) return <Navigate to="/forget" replace />;

  async function submit(event) {
    event.preventDefault();
    const { password, cpassword } = Object.fromEntries(new FormData(event.currentTarget));
    if (password !== cpassword) {
      toast.error("Passwords must match.");
      return;
    }
    try {
      const { data } = await axios.post(api + "/api/pass", { username, password, cpassword }, { withCredentials: true });
      if (data === "Password updated") {
        toast.success(data);
        navigate("/login");
      } else toast.error(data);
    } catch {
      toast.error("Could not update your password. Please try again.");
    }
  }

  return (
    <section className="panel auth">
      <h1>Set a new password</h1>
      <form onSubmit={submit}>
        <label>New password<input name="password" type="password" autoComplete="new-password" required /></label>
        <label>Confirm password<input name="cpassword" type="password" autoComplete="new-password" required /></label>
        <button className="button primary">Update password</button>
      </form>
    </section>
  );
}
