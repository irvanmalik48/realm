"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getContactClient, promisifyUnary, createMetadata } from "@/lib/grpc/client";
import { formatGrpcError } from "@/lib/grpc/errors";
import { clientIp, rateLimit } from "@/lib/security/request";

export interface ContactPayload {
  name: string;
  email: string;
  subject: string;
  message: string;
  _gotcha?: string;
}

export interface ContactActionResult {
  success: boolean;
  message: string;
}

// The same limits realm-api applies, so oversized input stops here
const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().min(3).max(254),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(5000),
  _gotcha: z.string().max(1000).optional(),
});

const CONTACT_WINDOW_MS = 10 * 60_000;

export async function submitContactFormAction(payload: ContactPayload): Promise<ContactActionResult> {
  const headersList = await headers();
  if (rateLimit("contact", headersList, 5, CONTACT_WINDOW_MS)) {
    return {
      success: false,
      message: "Too many contact requests. Please try again later.",
    };
  }

  const parsed = contactSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      success: false,
      message: "Please check the form: a field is missing, too short or too long.",
    };
  }

  try {
    const ip = clientIp(headersList);
    const userAgent = (headersList.get("user-agent") || "").slice(0, 512);
    const { name, email, subject, message, _gotcha } = parsed.data;

    const client = getContactClient();
    const metadata = createMetadata({ ip, userAgent, visitor: headersList });
    const res = await promisifyUnary<{
      name: string;
      email: string;
      subject: string;
      message: string;
      gotcha: string;
      ip_address: string;
      user_agent: string;
    }, { message?: string }>(
      client,
      "SendMessage",
      {
        name,
        email,
        subject,
        message,
        gotcha: _gotcha || "",
        ip_address: ip,
        user_agent: userAgent,
      },
      metadata
    );

    return {
      success: true,
      message: res.message || "Your message has been sent successfully.",
    };
  } catch (err: unknown) {
    const { message, status } = formatGrpcError(err);
    return {
      success: false,
      message:
        status >= 500
          ? "Failed to send message. Please try again later."
          : message,
    };
  }
}
