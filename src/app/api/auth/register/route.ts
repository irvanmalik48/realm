import { NextRequest, NextResponse } from "next/server";
import { getAuthClient, promisifyUnary, createMetadata } from "@/lib/grpc/client";
import { formatGrpcError } from "@/lib/grpc/errors";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const client = getAuthClient();
    const metadata = createMetadata();

    const data = await promisifyUnary<
      {
        email: string;
        username: string;
        password: string;
        full_name: string;
        avatar_url?: string;
      },
      { token?: string; user?: unknown }
    >(
      client,
      "Register",
      {
        email: body.email || "",
        username: body.username || "",
        password: body.password || "",
        full_name: body.full_name || "",
        avatar_url: body.avatar_url,
      },
      metadata
    );

    // The account is created here, but the session comes from signing in at Realm Accounts,
    // so the legacy token realm-api returns is not kept.
    return NextResponse.json(
      {
        status: "success",
        message: "Registration successful",
        user: data.user,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const { message, status } = formatGrpcError(error);
    return NextResponse.json({ error: message }, { status });
  }
}

