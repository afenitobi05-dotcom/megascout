import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';

const schema = z.object({ isRead: z.boolean() });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const { isRead } = schema.parse(await request.json());
    const result = getDb().prepare('UPDATE notifications SET is_read = ? WHERE id = ? AND user_id = ?').run(Number(isRead), id, user.id);
    if (result.changes === 0) throw new ApiError(404, 'Notification not found.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, 'Invalid update.'));
    return errorResponse(error);
  }
}
