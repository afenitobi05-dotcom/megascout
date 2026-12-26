import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { listAccountRows, toAccountDTO } from '@/lib/accounts';
import { listCampaignSummaries } from '@/lib/campaigns';
import { listConversationSummaries } from '@/lib/conversations';
import type { DashboardData } from '@/lib/types';

function startOfUtcDay(date: Date): Date {
  const copy = new Date(date);
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

export async function GET() {
  try {
    const user = await requireUser();
    const db = getDb();

    const accounts = listAccountRows(user.id).map(toAccountDTO);
    const totalRecipients = (db.prepare('SELECT COUNT(*) AS count FROM recipients WHERE user_id = ?').get(user.id) as { count: number }).count;
    const campaigns = db
      .prepare('SELECT status, total_recipients, sent_count, failed_count, bounced_count, reply_count FROM campaigns WHERE user_id = ?')
      .all(user.id) as { status: string; total_recipients: number; sent_count: number; failed_count: number; bounced_count: number; reply_count: number }[];

    let sent = 0;
    let failedCount = 0;
    let bounced = 0;
    let replies = 0;
    let queued = 0;
    for (const campaign of campaigns) {
      sent += campaign.sent_count;
      failedCount += campaign.failed_count;
      bounced += campaign.bounced_count;
      replies += campaign.reply_count;
      if (campaign.status === 'sending' || campaign.status === 'paused') {
        queued += Math.max(0, campaign.total_recipients - campaign.sent_count - campaign.failed_count - campaign.bounced_count);
      }
    }
    const unreadReplies = (db.prepare("SELECT COUNT(*) AS count FROM conversations WHERE user_id = ? AND status = 'unread'").get(user.id) as { count: number }).count;

    const since = startOfUtcDay(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
    const sentByDay = db
      .prepare(
        `SELECT substr(sent_at, 1, 10) AS day, COUNT(*) AS count FROM campaign_recipients
         WHERE user_id = ? AND sent_at IS NOT NULL AND sent_at >= ? AND status IN ('sent','bounced')
         GROUP BY substr(sent_at, 1, 10)`,
      )
      .all(user.id, since.toISOString()) as { day: string; count: number }[];
    const repliesByDay = db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM conversation_messages
         WHERE user_id = ? AND direction = 'inbound' AND created_at >= ? GROUP BY substr(created_at, 1, 10)`,
      )
      .all(user.id, since.toISOString()) as { day: string; count: number }[];
    const sentMap = new Map(sentByDay.map((row) => [row.day, row.count]));
    const replyMap = new Map(repliesByDay.map((row) => [row.day, row.count]));

    const activity: DashboardData['activity'] = [];
    for (let i = 0; i < 7; i += 1) {
      const day = new Date(since.getTime() + i * 24 * 60 * 60 * 1000);
      const key = day.toISOString().slice(0, 10);
      activity.push({
        date: key,
        label: day.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        sent: sentMap.get(key) || 0,
        replies: replyMap.get(key) || 0,
      });
    }

    const data: DashboardData = {
      stats: {
        connectedAccounts: accounts.filter((account) => account.status !== 'disconnected').length,
        activeAccounts: accounts.filter((account) => account.status === 'active' && account.health !== 'error').length,
        totalRecipients,
        totalCampaigns: campaigns.length,
        sent,
        failed: failedCount,
        bounced,
        replies,
        unreadReplies,
      },
      activity,
      breakdown: [
        { name: 'Sent', value: sent, color: '#4f46e5' },
        { name: 'Bounced', value: bounced, color: '#f59e0b' },
        { name: 'Failed', value: failedCount, color: '#ef4444' },
        { name: 'In queue', value: queued, color: '#cbd5e1' },
      ],
      recentCampaigns: listCampaignSummaries(user.id, 5),
      recentConversations: listConversationSummaries(user.id, 'all', 5),
      accounts,
    };

    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}
