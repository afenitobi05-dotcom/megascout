import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getAccountRow, isDemoAccount, requireAccountRow, toAccountDTO } from '@/lib/accounts';
import { buildAuthUrl } from '@/lib/oauth';
import { getDb, nowIso } from '@/lib/db';
import { logEvent } from '@/lib/log';

const schema = z.object({ action: z.enum(['disconnect', 'reconnect']) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const { action } = schema.parse(await request.json());
    const row = requireAccountRow(user.id, id);
    const db = getDb();

    if (action === 'disconnect') {
      db.prepare(
        `UPDATE accounts SET status = 'disconnected', health = 'healthy', last_error = NULL, updated_at = ? WHERE id = ? AND user_id = ?`,
      ).run(nowIso(), id, user.id);
      logEvent({ userId: user.id, event: 'account_disconnected', message: `${row.email} disconnected by the user.`, meta: { accountId: id } });
      return NextResponse.json({ account: toAccountDTO(getAccountRow(user.id, id)!) });
    }

    if (isDemoAccount(row)) {
      db.prepare(
        `UPDATE accounts SET status = 'active', health = 'healthy', last_error = NULL, last_sync_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
      ).run(nowIso(), nowIso(), id, user.id);
      logEvent({ userId: user.id, event: 'account_reconnected', message: `${row.email} reconnected.`, meta: { accountId: id } });
      return NextResponse.json({ account: toAccountDTO(getAccountRow(user.id, id)!) });
    }

    if (row.provider === 'gmail' || row.provider === 'outlook') {
      const url = buildAuthUrl(row.provider, user.id, true);
      return NextResponse.json({ requiresOAuth: true, url });
    }

    return NextResponse.json({
      requiresCredentials: true,
      message: 'Enter fresh SMTP and IMAP credentials to reconnect this account.',
      email: row.email,
    });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, 'Invalid action.'));
    return errorResponse(error);
  }
}
