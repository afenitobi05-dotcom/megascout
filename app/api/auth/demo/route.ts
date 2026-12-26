import { NextResponse } from 'next/server';
import { createSession, errorResponse } from '@/lib/auth';
import { ensureDemoUser } from '@/lib/demo-seed';

export async function POST() {
  try {
    const userId = ensureDemoUser();
    await createSession(userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
