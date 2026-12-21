
import { NextResponse } from "next/server";

export async function GET() {
  const mode = process.env.AGENT_MODE;

  if (mode !== "mock" && mode !== "live") {
    return NextResponse.json(
      { error: "Invalid server configuration." },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }

  return NextResponse.json(
    { mode },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
