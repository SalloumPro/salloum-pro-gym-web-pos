import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthPage = pathname.startsWith("/login");
  const isProtected =
    pathname.startsWith("/app") || pathname.startsWith("/platform");

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    secureCookie:
      forwardedProto === "https" || request.nextUrl.protocol === "https:",
  });

  if (isProtected && !token) {
    const url = new URL("/login", request.url);
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  if (isAuthPage && token) {
    return NextResponse.redirect(new URL("/app/home", request.url));
  }

  if (pathname.startsWith("/platform") && !token?.isPlatform) {
    return NextResponse.redirect(new URL("/app/home", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/platform/:path*", "/login"],
};
