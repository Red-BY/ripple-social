import { Navigate, Outlet, useLocation } from "react-router";
import { FullPageSpinner } from "@/components/states";
import { useAuth } from "./AuthProvider";

/** Renders the nested routes for a signed-in User; sends anyone else to the sign-in page. */
export function RequireUser() {
  const { user } = useAuth();
  const location = useLocation();

  if (user === undefined) return <FullPageSpinner />;
  if (user === null) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}
