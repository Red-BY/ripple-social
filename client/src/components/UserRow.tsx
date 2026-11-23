import type { ReactNode } from "react";
import { Link } from "react-router";
import { Avatar } from "@/components/Avatar";
import { profilePath } from "@/lib/profiles";
import type { UserLabel } from "@/lib/users";

/** A User in a list: avatar, display name, and Username linking to their Profile, with actions on the right. */
export function UserRow({ user, children }: { user: UserLabel; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b py-3 last:border-b-0">
      <Link to={profilePath(user.username)} className="group flex min-w-0 flex-1 basis-40 items-center gap-3">
        <Avatar displayName={user.displayName} src={user.avatarUrl} />
        <span className="min-w-0">
          <span className="block truncate font-semibold group-hover:underline">{user.displayName}</span>
          <span className="block truncate text-sm text-muted-foreground">@{user.username}</span>
        </span>
      </Link>
      {children && <span className="ml-auto flex gap-2">{children}</span>}
    </li>
  );
}
