import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { Profile, Strategy } from "passport-google-oauth20";

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "google") {
  constructor() {
    super({
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: process.env.GOOGLE_CALLBACK_URL!,
      scope: ["profile", "email"],
    });
  }

  async validate(accessToken: string, refreshToken: string, profile: Profile) {
    const email = profile.emails?.[0]?.value ?? null;
    const fullName = profile.displayName || "User";
    const avatarUrl = profile.photos?.[0]?.value ?? null;

    // Whatever we return is attached to req.user in controller
    return {
      provider: "GOOGLE",
      providerAccountId: profile.id,
      email,
      fullName,
      avatarUrl,
      accessToken,
      refreshToken,
    };
  }
}
