import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getConversationDetail } from '@/lib/conversations';
import { sendConversationReply } from '@/lib/campaigns';
import { htmlToText } from '@/lib/shared';

const schema = z.object({
  bodyHtml: z.string().min(1, 'Write a reply first.').max(100_000),
  bodyText: z.string().max(100_000).optional(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const body = schema.parse(await request.json());
    if (!htmlToText(body.bodyHtml).trim()) throw new ApiError(400, 'Write a reply first.');
    const result = await sendConversationReply(user, id, { bodyHtml: body.bodyHtml, bodyText: body.bodyText || htmlToText(body.bodyHtml) });
    const conversation = getConversationDetail(user.id, id);
    return NextResponse.json({ ok: true, ...result, conversation });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Write a reply first.'));
    return errorResponse(error);
  }
}
