import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/auth';
import { conversationCounts, listConversationSummaries } from '@/lib/conversations';

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const filter = new URL(request.url).searchParams.get('filter') || 'all';
    return NextResponse.json({
      conversations: listConversationSummaries(user.id, filter),
      counts: conversationCounts(user.id),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
