import { Navigate, Route, Routes } from "react-router";
import { RequireUser } from "@/auth/RequireUser";
import { AppLayout } from "@/components/AppLayout";
import { FollowersPage } from "@/pages/FollowersPage";
import { FollowRequestsPage } from "@/pages/FollowRequestsPage";
import { HomePage } from "@/pages/HomePage";
import { PostPage } from "@/pages/PostPage";
import { ProfileEditPage } from "@/pages/ProfileEditPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { SignInPage } from "@/pages/SignInPage";
import { UsersPage } from "@/pages/UsersPage";

export default function App() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route element={<RequireUser />}>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/users/:username" element={<ProfilePage />} />
          <Route path="/users/:username/followers" element={<FollowersPage />} />
          <Route path="/requests" element={<FollowRequestsPage />} />
          <Route path="/posts/:postId" element={<PostPage />} />
          <Route path="/profile/edit" element={<ProfileEditPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
