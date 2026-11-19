import { Navigate, Route, Routes } from "react-router";
import { RequireUser } from "@/auth/RequireUser";
import { HomePage } from "@/pages/HomePage";
import { PostPage } from "@/pages/PostPage";
import { ProfileEditPage } from "@/pages/ProfileEditPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { SignInPage } from "@/pages/SignInPage";

export default function App() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route element={<RequireUser />}>
        <Route index element={<HomePage />} />
        <Route path="/users/:username" element={<ProfilePage />} />
        <Route path="/posts/:postId" element={<PostPage />} />
        <Route path="/profile/edit" element={<ProfileEditPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
