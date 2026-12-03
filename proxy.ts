import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifyUserSession } from "@/lib/session";

function isWithinArea(pathname: string, area: string) {
  return pathname === area || pathname.startsWith(`${area}/`);
}

export function proxy(request: NextRequest) {
<<<<<<< HEAD
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const apiBaseUrl = process.env.API_BASE_URL?.trim();
    if (!apiBaseUrl) return NextResponse.next();

    const origin = request.headers.get("origin");
    if (origin && origin !== request.nextUrl.origin) {
      return Response.json({ error: "Origin is not allowed." }, { status: 403 });
    }

    const headers = new Headers(request.headers);
    headers.set("origin", new URL(apiBaseUrl).origin);
    return NextResponse.next({ request: { headers } });
  }

=======
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  const session = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = verifyUserSession(session);
  if (!user) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }

  if (user?.role === "admin" && !isWithinArea(request.nextUrl.pathname, "/dashboard/admin")) {
    return NextResponse.redirect(new URL("/dashboard/admin", request.url));
  }
  if (user?.role === "city_manager" && !isWithinArea(request.nextUrl.pathname, "/dashboard/manager")) {
    return NextResponse.redirect(new URL("/dashboard/manager", request.url));
  }
  if (user?.role === "rider" && !isWithinArea(request.nextUrl.pathname, "/dashboard/rider")) {
    return NextResponse.redirect(new URL("/dashboard/rider", request.url));
  }
  if (user?.role === "inquiry_officer" && !isWithinArea(request.nextUrl.pathname, "/dashboard/inquiry")) {
    return NextResponse.redirect(new URL("/dashboard/inquiry", request.url));
  }

  return NextResponse.next();
}

export const config = {
<<<<<<< HEAD
  matcher: ["/dashboard/:path*", "/api/:path*"],
=======
  matcher: ["/dashboard/:path*"],
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
};
