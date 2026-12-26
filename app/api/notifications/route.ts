import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { mapNotification } from '@/lib/notifications';

export async function GET() {
  try {
    const user = await requireUser();
    const rows = getDb()
      .prepare('SELECT id, type, title, body, link, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(user.id) as { id: string; type: string; title: string; body: string; link: string; is_read: number; created_at: string }[];
    return NextResponse.json({
      notifications: rows.map(mapNotification),
      unreadCount: rows.filter((row) => !row.is_read).length,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
