import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: firstIssue
            ? `${firstIssue.path.join('.') || 'request'}: ${firstIssue.message}`
            : 'Invalid request payload.',
          details: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      },
      { status: 400 }
    );
  }

  if (error instanceof SyntaxError) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      },
      { status: 400 }
    );
  }

  // Handle Mongoose duplicate key errors safely without leaking DB internals
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: number }).code === 11000
  ) {
    return NextResponse.json(
      {
        error: {
          code: 'CONFLICT',
          message: 'A record with that unique value already exists.',
        },
      },
      { status: 409 }
    );
  }

  if (
    error instanceof Error &&
    (error.message.includes('MONGODB_URI environment variable is not defined') ||
      error.message.includes('JWT_SECRET environment variable must be set'))
  ) {
    console.error('[NimbusLab Config Error]', error.message);
    return NextResponse.json(
      {
        error: {
          code: 'SERVER_CONFIG_ERROR',
          message: 'Server environment configuration is incomplete. Check required environment variables.',
        },
      },
      { status: 503 }
    );
  }

  console.error('[NimbusLab API Error]', error);
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred. Please try again.',
      },
    },
    { status: 500 }
  );
}
