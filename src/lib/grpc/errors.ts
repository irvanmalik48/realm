import { status as grpcStatus, type Metadata } from "@grpc/grpc-js";
import { NextResponse } from "next/server";

export function grpcStatusToHttpStatus(code?: number): number {
  switch (code) {
    case grpcStatus.OK:
      return 200;
    case grpcStatus.INVALID_ARGUMENT:
    case grpcStatus.FAILED_PRECONDITION:
    case grpcStatus.OUT_OF_RANGE:
      return 400;
    case grpcStatus.UNAUTHENTICATED:
      return 401;
    case grpcStatus.PERMISSION_DENIED:
      return 403;
    case grpcStatus.NOT_FOUND:
      return 404;
    case grpcStatus.ALREADY_EXISTS:
    case grpcStatus.ABORTED:
      return 409;
    case grpcStatus.RESOURCE_EXHAUSTED:
      return 429;
    case grpcStatus.UNIMPLEMENTED:
      return 501;
    case grpcStatus.UNAVAILABLE:
      return 503;
    case grpcStatus.DEADLINE_EXCEEDED:
      return 504;
    default:
      return 500;
  }
}

export interface GrpcErrorLike {
  code?: number;
  details?: string;
  message?: string;
  metadata?: Metadata;
}

export function formatGrpcError(err: unknown): { message: string; status: number } {
  const e = err as GrpcErrorLike | undefined;
  const httpStatus = grpcStatusToHttpStatus(e?.code);
  // The raw text of server faults can name internal addresses, which helps nobody outside
  let message = "Internal server error";
  if (httpStatus === 503 || httpStatus === 504) {
    message = "Service is unavailable right now. Try again in a moment.";
  } else if (httpStatus < 500 && e?.details) {
    message = e.details;
  }
  return { message, status: httpStatus };
}

/** The error as a JSON response, with realm-api's retry-after when a limit was hit. */
export function grpcErrorResponse(err: unknown): NextResponse {
  const { message, status } = formatGrpcError(err);
  const retryAfter = String(
    (err as GrpcErrorLike | undefined)?.metadata?.get("retry-after")[0] ?? "",
  );
  return NextResponse.json(
    { error: message },
    {
      status,
      headers:
        status === 429 && /^\d{1,6}$/.test(retryAfter)
          ? { "Retry-After": retryAfter }
          : undefined,
    },
  );
}
