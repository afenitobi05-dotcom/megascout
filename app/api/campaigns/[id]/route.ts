import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getCampaignDetail, requireCampaignRow } from '@/lib/campaigns';
import { getDb, nowIso } from '@/lib/db';
import { getAccountRow } from '@/lib/accounts';
import { wakeWorker } from '@/lib/worker';
import { logEvent } from '@/lib/log';

const schema = z.object({ action: z.enum(['pause', 'resume', 'cancel']) });

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    return NextResponse.json({ campaign: getCampaignDetail(user.id, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const { action } = schema.parse(await request.json());
    const campaign = requireCampaignRow(user.id, id);
    const db = getDb();
    const now = nowIso();

    if (action === 'pause') {
      if (campaign.status !== 'sending') throw new ApiError(409, 'Only a sending campaign can be paused.');
      db.prepare("UPDATE campaigns SET status = 'paused', updated_at = ? WHERE id = ? AND user_id = ?").run(now, id, user.id);
      logEvent({ userId: user.id, event: 'campaign_paused', message: `"${campaign.name}" paused by the user.`, meta: { campaignId: id } });
    } else if (action === 'resume') {
      if (campaign.status !== 'paused') throw new ApiError(409, 'Only a paused campaign can be resumed.');
      const pending = (db.prepare("SELECT COUNT(*) AS count FROM campaign_recipients WHERE campaign_id = ? AND status = 'pending'").get(id) as { count: number }).count;
      if (pending === 0) throw new ApiError(409, 'This campaign has no pending recipients left.');
      const accountIds = JSON.parse(campaign.account_ids || '[]') as string[];
      const active = accountIds.map((accountId) => getAccountRow(user.id, accountId)).filter((row) => row && row.status === 'active' && row.health !== 'error');
      if (active.length === 0) throw new ApiError(400, 'Reconnect at least one selected sending account before resuming.');
      db.prepare("UPDATE campaigns SET status = 'sending', updated_at = ? WHERE id = ? AND user_id = ?").run(now, id, user.id);
      logEvent({ userId: user.id, event: 'campaign_resumed', message: `"${campaign.name}" resumed.`, meta: { campaignId: id } });
      wakeWorker();
    } else {
      if (campaign.status !== 'sending' && campaign.status !== 'paused') throw new ApiError(409, 'Only an active or paused campaign can be cancelled.');
      const tx = db.transaction(() => {
        db.prepare("UPDATE campaigns SET status = 'cancelled', completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(now, now, id, user.id);
        db.prepare("UPDATE campaign_recipients SET status = 'skipped' WHERE campaign_id = ? AND status = 'pending'").run(id);
      });
      tx();
      logEvent({ userId: user.id, event: 'campaign_cancelled', message: `"${campaign.name}" cancelled by the user.`, meta: { campaignId: id } });
    }

    return NextResponse.json({ campaign: getCampaignDetail(user.id, id) });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, 'Invalid action.'));
    return errorResponse(error);
  }
}
