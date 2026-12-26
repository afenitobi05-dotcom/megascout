import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { ACCOUNT_LIMIT } from '@/lib/accounts';

export async function GET() {
  try {
    const user = await requireUser();
    const db = getDb();
    const unreadReplies = (db.prepare("SELECT COUNT(*) AS count FROM conversations WHERE user_id = ? AND status = 'unread'").get(user.id) as { count: number }).count;
    const unreadNotifications = (db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0').get(user.id) as { count: number }).count;
    const accounts = db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'active' AND health != 'error' THEN 1 ELSE 0 END) AS active FROM accounts WHERE user_id = ?").get(user.id) as { total: number; active: number | null };
    return NextResponse.json({
      unreadReplies,
      unreadNotifications,
      totalAccounts: accounts.total,
      activeAccounts: accounts.active || 0,
      accountLimit: ACCOUNT_LIMIT,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
