import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function POST() {
  try {
    const user = await requireUser();
    getDb().prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
