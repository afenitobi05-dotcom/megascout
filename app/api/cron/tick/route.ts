import { NextResponse } from 'next/server';
import { errorResponse, ApiError } from '@/lib/auth';
import { runTickOnce } from '@/lib/worker';

export async function POST(request: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || request.headers.get('x-cron-secret') !== secret) {
      throw new ApiError(403, 'Forbidden.');
    }
    await runTickOnce();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
