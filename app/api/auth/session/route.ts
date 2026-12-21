
import { NextRequest, NextResponse } from "next/server";

import {
  verifySession,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(
    SESSION_COOKIE_NAME
  )?.value;

  const session = verifySession(token);

  return NextResponse.json(
    {
      authenticated: Boolean(session),
      username: session?.username ?? null,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
