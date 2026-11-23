import { Waves } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FullPageSpinner } from "@/components/states";
import { ApiError } from "@/lib/api";
import { ThemeToggle } from "@/theme/ThemeToggle";

type Mode = "sign-in" | "register";

export function SignInPage() {
  const { user, signIn, register, tryAsGuest } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user === undefined) return <FullPageSpinner />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from ?? "/";
    return <Navigate to={from} replace />;
  }

  const isRegister = mode === "register";

  async function attempt(action: () => Promise<void>) {
    setError(null);
    setSubmitting(true);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void attempt(() => (isRegister ? register : signIn)({ username, password }));
  }

  function switchMode() {
    setMode(isRegister ? "sign-in" : "register");
    setError(null);
  }

  return (
    <main className="relative flex min-h-svh items-center justify-center bg-gradient-to-b from-primary/10 to-background px-4 py-10">
      <ThemeToggle className="absolute top-3 right-3 text-muted-foreground" />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Waves className="size-6 text-primary" aria-hidden />
            Ripple
          </CardTitle>
          <CardDescription>{isRegister ? "Register to join Ripple." : "Sign in to continue."}</CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                autoComplete="username"
                required
                minLength={isRegister ? 3 : undefined}
                maxLength={isRegister ? 20 : undefined}
                pattern={isRegister ? "[A-Za-z0-9_]+" : undefined}
                title={isRegister ? "3–20 letters, digits, or underscores" : undefined}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                required
                minLength={isRegister ? 8 : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </CardContent>
          <CardFooter className="mt-6 flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              {isRegister ? "Register" : "Sign in"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={submitting}
              onClick={() => void attempt(tryAsGuest)}
            >
              Try as guest
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              A guest session lasts 24 hours and can't be resumed after you sign out.
            </p>
            <Button type="button" variant="link" onClick={switchMode}>
              {isRegister ? "Already registered? Sign in" : "New to Ripple? Register"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
