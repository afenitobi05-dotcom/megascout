import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getConversationDetail } from '@/lib/conversations';
import { getDb, nowIso } from '@/lib/db';

const schema = z.object({
  markRead: z.boolean().optional(),
  needsAttention: z.boolean().optional(),
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const conversation = getConversationDetail(user.id, id);
    if (!conversation) throw new ApiError(404, 'Conversation not found.');
    return NextResponse.json({ conversation });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = schema.parse(await request.json());
    const db = getDb();
    const existing = db.prepare('SELECT id, status FROM conversations WHERE id = ? AND user_id = ?').get(id, user.id) as
      | { id: string; status: string }
      | undefined;
    if (!existing) throw new ApiError(404, 'Conversation not found.');

    if (body.markRead) {
      db.prepare("UPDATE conversations SET status = 'read', updated_at = ? WHERE id = ? AND user_id = ? AND status = 'unread'").run(nowIso(), id, user.id);
    }
    if (body.needsAttention !== undefined) {
      if (body.needsAttention) {
        db.prepare("UPDATE conversations SET status = 'needs_attention', updated_at = ? WHERE id = ? AND user_id = ?").run(nowIso(), id, user.id);
      } else {
        const latest = db
          .prepare('SELECT direction FROM conversation_messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1')
          .get(id) as { direction: string } | undefined;
        const next = latest?.direction === 'outbound' ? 'replied' : 'read';
        db.prepare('UPDATE conversations SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(next, nowIso(), id, user.id);
      }
    }

    const conversation = getConversationDetail(user.id, id);
    return NextResponse.json({ conversation });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, 'Invalid update.'));
    return errorResponse(error);
  }
}
