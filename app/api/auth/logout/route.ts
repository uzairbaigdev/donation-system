import { withApiErrors } from '@/lib/api-errors';
import { SESSION_COOKIE_NAME } from "@/lib/session";
import { NextResponse } from "next/server";

async function handlePOST(request: Request) {
<<<<<<< HEAD
  const apiBaseUrl = process.env.API_BASE_URL?.trim();
  if (apiBaseUrl) {
    const headers = new Headers();
    const cookie = request.headers.get("cookie");
    const origin = request.headers.get("origin");
    if (cookie) headers.set("cookie", cookie);
    if (origin) headers.set("origin", origin);

    const upstreamResponse = await fetch(new URL("/api/auth/logout", apiBaseUrl), {
      method: "POST",
      headers,
      redirect: "manual",
      cache: "no-store",
    });

    if (upstreamResponse.status !== 303) {
      return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        headers: {
          "Content-Type": upstreamResponse.headers.get("Content-Type") ?? "application/json",
        },
      });
    }
  }

=======
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  const response = NextResponse.redirect(new URL("/sign-in", request.url), 303);
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export const POST = withApiErrors(handlePOST);
