import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/auth';
import { queueCampaign } from '@/lib/campaigns';
import { wakeWorker } from '@/lib/worker';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const result = queueCampaign(user.id, id);
    wakeWorker();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error);
  }
}
