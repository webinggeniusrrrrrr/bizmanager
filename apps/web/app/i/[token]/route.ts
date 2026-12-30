import { NextRequest, NextResponse } from "next/server";

export function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  return params.then(({ token }) => {
    if (!token || !/^[a-zA-Z0-9_-]+$/.test(token)) {
      return NextResponse.redirect(new URL("/staff", request.url));
    }
    const destination = new URL("/accept-invite", request.url);
    destination.searchParams.set("token", token);
    return NextResponse.redirect(destination);
  });
}
