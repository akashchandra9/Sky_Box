import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import Login from "./components/Login/login";
import Register from "./components/Register/register";
import Detail from "./components/detail";
import Forget from "./components/forget";
import Pass from "./components/pass";
import Updo from "./components/updo";
import Down from "./components/down";
import Index from "./components/index";
import Navbar from "./components/Navbar/Navbar2";
import { UserContextProvider } from "./components/UserContext";

export default function App() {
  return (
    <BrowserRouter>
      <UserContextProvider>
        <Navbar />
        <main className="page">
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/detail" element={<Detail />} />
            <Route path="/forget" element={<Forget />} />
            <Route path="/pass" element={<Pass />} />
            <Route path="/updo" element={<Updo />} />
            <Route path="/down" element={<Down />} />
          </Routes>
        </main>
        <ToastContainer className="sky-notices" position="bottom-right" theme="dark" hideProgressBar autoClose={3500} limit={3} />
      </UserContextProvider>
    </BrowserRouter>
  );
}
