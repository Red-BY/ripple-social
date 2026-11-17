import { Passport } from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { findPublicUser, type PublicUser, verifyCredentials } from "./users.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    // Passport puts the signed-in User on req.user.
    interface User extends PublicUser {}
  }
}

export type PassportInstance = InstanceType<typeof Passport>;

export function createPassport(): PassportInstance {
  const passport = new Passport();

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await verifyCredentials(username, password);
        done(null, user ?? false);
      } catch (error) {
        done(error);
      }
    }),
  );

  passport.serializeUser<string>((user, done) => done(null, user.id));
  passport.deserializeUser<string>(async (id, done) => {
    try {
      // A deleted User's session simply stops being signed in.
      done(null, (await findPublicUser(id)) ?? false);
    } catch (error) {
      done(error);
    }
  });

  return passport;
}
