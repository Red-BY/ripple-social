import { useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useAuth, type User } from "@/auth/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { CharacterRing } from "@/components/CharacterRing";
import { ProfileLink } from "@/components/PreloadLinks";
import { isOverLimit } from "@/components/character-ring";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { ACCEPTED_IMAGE_TYPES, imageFileProblem } from "@/lib/images";
import { editProfile, MAX_BIO_LENGTH, MAX_DISPLAY_NAME_LENGTH, profilePath, uploadAvatar } from "@/lib/profiles";
import { profileEdited } from "@/lib/remembered";

/** The signed-in User edits their own avatar, display name, and bio. */
export function ProfileEditPage() {
  const { user } = useAuth();
  // RequireUser only renders this page for a signed-in User.
  return <ProfileEditForm user={user!} />;
}

function ProfileEditForm({ user }: { user: User }) {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [bio, setBio] = useState(user.bio);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      profileEdited(queryClient, await editProfile(user.username, { displayName, bio }));
      // The upload already succeeded, so a failed refresh isn't an error to show here.
      refreshUser().catch((error: unknown) => console.error(error));
      navigate(profilePath(user.username));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex justify-center px-4 py-6 sm:py-8">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-2xl">Edit profile</CardTitle>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            <AvatarField user={user} />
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
                value={bio}
                onChange={(event) => setBio(event.target.value)}
              />
              <CharacterRing text={bio} max={MAX_BIO_LENGTH} className="self-end" />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </CardContent>
          <CardFooter className="mt-2 flex justify-end gap-3">
            <Button asChild type="button" variant="ghost">
              <ProfileLink username={user.username}>Cancel</ProfileLink>
            </Button>
            <Button type="submit" disabled={submitting || isOverLimit(bio, MAX_BIO_LENGTH)}>
              Save
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}

/** The signed-in User's avatar, replaced as soon as they choose a new image (the Save button isn't needed). */
function AvatarField({ user }: { user: User }) {
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  // Shown straight from the upload, while the signed-in User (and so every other avatar of theirs) refreshes.
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function handleImageChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clear the input so choosing the same file again still fires a change.
    event.target.value = "";
    if (!file) return;
    const problem = imageFileProblem(file);
    setError(problem);
    if (problem) return;
    setUploading(true);
    try {
      const profile = await uploadAvatar(user.username, file);
      setAvatarUrl(profile.avatarUrl);
      profileEdited(queryClient, profile);
      // The upload already succeeded, so a failed refresh isn't an error to show here.
      refreshUser().catch((error: unknown) => console.error(error));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <Avatar displayName={user.displayName} src={avatarUrl} className="size-20 text-2xl" />
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={handleImageChosen}
        />
        <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => fileInput.current?.click()}>
          <Camera />
          {uploading ? "Uploading…" : avatarUrl ? "Change avatar" : "Upload avatar"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
