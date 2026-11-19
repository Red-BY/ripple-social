import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth, type User } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { editProfile, MAX_BIO_LENGTH, MAX_DISPLAY_NAME_LENGTH, profilePath } from "@/lib/profiles";

/** The signed-in User edits their own display name and bio. */
export function ProfileEditPage() {
  const { user } = useAuth();
  // RequireUser only renders this page for a signed-in User.
  return <ProfileEditForm user={user!} />;
}

function ProfileEditForm({ user }: { user: User }) {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await editProfile(user.username, { displayName, bio });
      await refreshUser();
      navigate(profilePath(user.username));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Edit profile</CardTitle>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="displayName">Display name</Label>
              <Input
                id="displayName"
                required
                maxLength={MAX_DISPLAY_NAME_LENGTH}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="bio">Bio</Label>
              <Textarea
                id="bio"
                maxLength={MAX_BIO_LENGTH}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
              />
              <p className="text-right text-xs text-muted-foreground">
                {bio.length}/{MAX_BIO_LENGTH}
              </p>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </CardContent>
          <CardFooter className="mt-2 flex justify-end gap-3">
            <Button asChild type="button" variant="ghost">
              <Link to={profilePath(user.username)}>Cancel</Link>
            </Button>
            <Button type="submit" disabled={submitting}>
              Save
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
