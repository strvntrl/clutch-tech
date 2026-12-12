import { NextResponse } from "next/server";
import { signSessionToken, SESSION_COOKIE_NAME, SESSION_MAX_AGE } from "@/lib/session";

export async function POST() {
  try {
    const token = await signSessionToken({
      userId: 0,
      username: "guest",
      fullName: "Tamu",
      role: "guest",
    });

    const res = NextResponse.json({
      status: true,
      user: { username: "guest", fullName: "Tamu", role: "guest" },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });

    return res;
  } catch (error) {
    console.error("Guest login error:", error);
    return NextResponse.json({ status: false, error: "Gagal masuk sebagai tamu" }, { status: 500 });
  }
}
