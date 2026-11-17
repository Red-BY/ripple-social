import { Navigate, Route, Routes } from "react-router";
import { RequireUser } from "@/auth/RequireUser";
import { HomePage } from "@/pages/HomePage";
import { SignInPage } from "@/pages/SignInPage";

export default function App() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route element={<RequireUser />}>
        <Route index element={<HomePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
