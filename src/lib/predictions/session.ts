import { cookies } from "next/headers";

export const PLAYER_PREDICTION_COOKIE = "movifest_player_pick_session";

export async function readPlayerPredictionSession(): Promise<string | undefined> {
  return (await cookies()).get(PLAYER_PREDICTION_COOKIE)?.value;
}

export function playerSessionCookieOptions(expiresAt: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  };
}
