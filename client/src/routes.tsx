import { Navigate, Outlet, ScrollRestoration, type RouteObject } from "react-router";
import { AuthProvider } from "@/auth/AuthProvider";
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

/**
 * The root layout: the session for every page, and scroll restoration. Back and Forward return to where that history
 * entry was scrolled (every page shows its remembered content in the first frame, so the position is there to return
 * to); any other navigation starts at the top, unless it opts out with `preventScrollReset`.
 */
function Root() {
  return (
    <AuthProvider>
      <ScrollRestoration />
      <Outlet />
    </AuthProvider>
  );
}

export const routes: RouteObject[] = [
  {
    element: <Root />,
    children: [
      { path: "/sign-in", element: <SignInPage /> },
      {
        element: <RequireUser />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { index: true, element: <HomePage /> },
              { path: "/users", element: <UsersPage /> },
              { path: "/users/:username", element: <ProfilePage /> },
              { path: "/users/:username/followers", element: <FollowersPage /> },
              { path: "/requests", element: <FollowRequestsPage /> },
              { path: "/posts/:postId", element: <PostPage /> },
              { path: "/profile/edit", element: <ProfileEditPage /> },
              { path: "*", element: <Navigate to="/" replace /> },
            ],
          },
        ],
      },
    ],
  },
];
