import { NextResponse } from 'next/server';
import { destroySession, errorResponse } from '@/lib/auth';

export async function POST() {
  try {
    await destroySession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
