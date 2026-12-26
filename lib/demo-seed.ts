import { getDb, nowIso } from './db';
import { encryptJson, newId } from './crypto';
import { hashPassword } from './auth';
import { textToHtml, templateVars, renderTemplate, truncate } from './shared';
import type { RecipientInput } from './types';

const FIRST = [
  'Sarah', 'Marcus', 'Priya', 'Daniel', 'Olivia', 'James', 'Elena', 'Noah', 'Maya', 'Lucas', 'Zoe', 'Ethan',
  'Leila', 'Owen', 'Nina', 'Caleb', 'Ruby', 'Felix', 'Amara', 'Hugo', 'Clara', 'Theo', 'Imani', 'Victor',
];
const LAST = [
  'Chen', 'Johnson', 'Patel', 'Kim', 'Brown', 'Wilson', 'Garcia', 'Miller', 'Davis', 'Anderson', 'Thomas',
  'Moore', 'Hassan', 'Clark', 'Rossi', 'Lewis', 'Nguyen', 'Weber', 'Okafor', 'Silva', 'Novak', 'Martin', 'Brooks', 'Reed',
];
const COMPANIES = [
  'Lumen Labs', 'Kestrel AI', 'Northwind Digital', 'Oak & Pine', 'Brightline', 'Tandem Works', 'Cobalt Studio',
  'Fieldnote', 'Mosaic Growth', 'Juniper Health', 'Blue Harbor', 'Arbor Finance', 'Loftworks', 'Pilot & Co',
  'Sundial', 'Copperline', 'Quill & Co', 'Atlas Tiny', 'Waveform', 'Goodkind', 'Vertex Labs', 'Paperplane',
  'Hearthside', 'Mint Condition',
];

function makePeople(domain: string, count: number, offset: number, startIndex = 0): RecipientInput[] {
  const people: RecipientInput[] = [];
  for (let i = 0; i < count; i += 1) {
    const n = startIndex + i + offset;
    const first = FIRST[n % FIRST.length];
    const last = LAST[(n * 5 + offset) % LAST.length];
    people.push({
      email: `${first}.${last}@${domain}`.toLowerCase(),
      first_name: first,
      last_name: last,
      company: COMPANIES[(n * 3 + offset) % COMPANIES.length],
    });
  }
  return people;
}

function ago(ms: number): string {
  return new Date(Date.now() - ms).toISOString();
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function ensureDemoUser(): string {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get('usr_demo') as { id: string } | undefined;
  if (existing) return existing.id;

  const now = nowIso();
  const passwordHash = hashPassword('demo1234');

  const seed = db.transaction(() => {
    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, signature, settings, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'usr_demo',
      'Alex Morgan',
      'demo@megascout.app',
      passwordHash,
      'Alex Morgan\nFounder, Northstar Studio\nmegascout.app',
      JSON.stringify({
        notifications: { replies: true, bounces: true, accountIssues: true, campaignUpdates: true, sendingErrors: true },
      }),
      ago(45 * DAY),
    );

    const accounts = [
      {
        id: 'acc_seed_g1', provider: 'gmail', email: 'alex@northstarstudio.co', name: 'Alex Morgan', status: 'active',
        health: 'healthy', sentToday: 34, sentHour: 6, daily: 400, hourly: 45, created: ago(45 * DAY),
      },
      {
        id: 'acc_seed_g2', provider: 'gmail', email: 'hello@northstarstudio.co', name: 'Northstar Studio', status: 'active',
        health: 'healthy', sentToday: 9, sentHour: 2, daily: 400, hourly: 45, created: ago(38 * DAY),
      },
      {
        id: 'acc_seed_o1', provider: 'outlook', email: 'alex@northstarhq.com', name: 'Alex Morgan', status: 'active',
        health: 'healthy', sentToday: 17, sentHour: 3, daily: 300, hourly: 40, created: ago(30 * DAY),
      },
      {
        id: 'acc_seed_o2', provider: 'outlook', email: 'sales@northstarhq.com', name: 'Northstar Sales', status: 'disconnected',
        health: 'error', sentToday: 0, sentHour: 0, daily: 300, hourly: 40, created: ago(21 * DAY),
      },
    ];
    const insertAccount = db.prepare(
      `INSERT INTO accounts (id, user_id, provider, email, display_name, status, health, encrypted_credentials,
         daily_limit, hourly_limit, sent_today, sent_hour, usage_day, usage_hour, last_sync_at, last_error, created_at, updated_at)
       VALUES (?, 'usr_demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const account of accounts) {
      insertAccount.run(
        account.id,
        account.provider,
        account.email,
        account.name,
        account.status,
        account.health,
        encryptJson({ mode: 'demo' }),
        account.daily,
        account.hourly,
        account.sentToday,
        account.sentHour,
        new Date().toISOString().slice(0, 10),
        new Date().toISOString().slice(0, 13),
        ago(4 * MINUTE),
        account.status === 'disconnected' ? 'Refresh token expired. Reconnect this account to resume syncing.' : null,
        account.created,
        account.status === 'disconnected' ? ago(6 * HOUR) : ago(4 * MINUTE),
      );
    }

    const accountByKey: Record<string, { id: string; email: string; name: string }> = {
      g1: { id: 'acc_seed_g1', email: 'alex@northstarstudio.co', name: 'Alex Morgan' },
      g2: { id: 'acc_seed_g2', email: 'hello@northstarstudio.co', name: 'Northstar Studio' },
      o1: { id: 'acc_seed_o1', email: 'alex@northstarhq.com', name: 'Alex Morgan' },
      o2: { id: 'acc_seed_o2', email: 'sales@northstarhq.com', name: 'Northstar Sales' },
    };

    const listDefinitions = [
      { id: 'lst_seed_founders', name: 'SaaS Founders — Q1', people: makePeople('example.com', 24, 0), created: ago(20 * DAY), updated: ago(4 * DAY) },
      { id: 'lst_seed_agencies', name: 'Agency Partners', people: makePeople('example.org', 18, 6, 3), created: ago(17 * DAY), updated: ago(6 * DAY) },
      { id: 'lst_seed_beta', name: 'Beta Waitlist', people: makePeople('example.net', 12, 11, 5), created: ago(9 * DAY), updated: ago(2 * DAY) },
    ];
    const insertList = db.prepare('INSERT INTO recipient_lists (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
    const insertRecipient = db.prepare(
      `INSERT INTO recipients (id, list_id, user_id, email, first_name, last_name, company, created_at) VALUES (?, ?, 'usr_demo', ?, ?, ?, ?, ?)`,
    );
    const peopleByList: Record<string, (RecipientInput & { id: string })[]> = {};
    for (const list of listDefinitions) {
      insertList.run(list.id, 'usr_demo', list.name, list.created, list.updated);
      peopleByList[list.id] = list.people.map((person, index) => {
        const id = `rcp_${list.id.replace('lst_seed_', '')}_${String(index).padStart(2, '0')}`;
        insertRecipient.run(id, list.id, person.email, person.first_name, person.last_name, person.company, list.created);
        return { ...person, id };
      });
    }

    type ConversationSeed = {
      campaignId: string;
      listId: string;
      recipientIndex: number;
      accountKey: string;
      status: 'unread' | 'read' | 'replied' | 'needs_attention';
      replyAt: string;
      repliedAt?: string;
      replyText: string;
      replySubject?: string;
      userReplyText?: string;
      campaignSubject: string;
      campaignBody: string;
      sentAt: string;
    };

    const seedConvo = (seedData: ConversationSeed) => {
      const person = peopleByList[seedData.listId][seedData.recipientIndex];
      const account = accountByKey[seedData.accountKey];
      const contactName = `${person.first_name} ${person.last_name}`;
      const conversationId = `cnv_seed_${seedData.campaignId.replace('cmp_seed_', '')}_${seedData.recipientIndex}`;
      const replySubject = seedData.replySubject || (/^re:/i.test(seedData.campaignSubject) ? seedData.campaignSubject : `Re: ${seedData.campaignSubject}`);
      const replyHtml = textToHtml(seedData.replyText);
      const lastAt = seedData.repliedAt || seedData.replyAt;

      db.prepare(
        `INSERT INTO conversations (id, user_id, campaign_id, account_id, contact_email, contact_name, subject, status, last_message_at, created_at, updated_at)
         VALUES (?, 'usr_demo', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(conversationId, seedData.campaignId, account.id, person.email, contactName, replySubject, seedData.status, lastAt, seedData.replyAt, now);

      const originalHtml = renderTemplate(seedData.campaignBody, templateVars(person));
      db.prepare(
        `INSERT INTO conversation_messages (id, conversation_id, user_id, direction, from_email, to_email, account_id, subject, body_html, body_text, provider_message_id, created_at)
         VALUES (?, ?, 'usr_demo', 'outbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        newId('msg'),
        conversationId,
        account.email,
        person.email,
        account.id,
        seedData.campaignSubject,
        originalHtml,
        seedData.campaignSubject,
        `orig:${conversationId}`,
        seedData.sentAt,
      );
      db.prepare(
        `INSERT INTO conversation_messages (id, conversation_id, user_id, direction, from_email, to_email, account_id, subject, body_html, body_text, provider_message_id, created_at)
         VALUES (?, ?, 'usr_demo', 'inbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        newId('msg'),
        conversationId,
        person.email,
        account.email,
        account.id,
        replySubject,
        replyHtml,
        seedData.replyText,
        `seed-in:${conversationId}`,
        seedData.replyAt,
      );
      if (seedData.repliedAt && seedData.userReplyText) {
        const replyHtmlText = textToHtml(seedData.userReplyText);
        db.prepare(
          `INSERT INTO conversation_messages (id, conversation_id, user_id, direction, from_email, to_email, account_id, subject, body_html, body_text, provider_message_id, created_at)
           VALUES (?, ?, 'usr_demo', 'outbound', ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          newId('msg'),
          conversationId,
          account.email,
          person.email,
          account.id,
          replySubject,
          replyHtmlText,
          seedData.userReplyText,
          `seed-out:${conversationId}`,
          seedData.repliedAt,
        );
      }
      return conversationId;
    };

    type CampaignSeed = {
      id: string;
      name: string;
      subject: string;
      bodyHtml: string;
      status: 'completed' | 'paused' | 'draft';
      listId: string;
      accountKeys: string[];
      sendingMode: 'round_robin' | 'single';
      created: string;
      started?: string;
      completed?: string;
      updated: string;
      statuses: Record<number, 'bounced' | 'failed' | 'pending'>;
      replyCount: number;
      attachments?: { name: string; mime: string; text: string }[];
    };

    const campaignSeeds: CampaignSeed[] = [
      {
        id: 'cmp_seed_q1',
        name: 'Q1 Product Launch — Founders',
        subject: 'A faster way to manage outbound?',
        bodyHtml:
          '<p>Hi {{first_name}},</p><p>I noticed {{company}} is growing quickly, and I wanted to share something we built for teams like yours.</p><p>MegaScout brings every sending inbox, recipient list, and reply into one calm dashboard. No more tab switching to find out who answered.</p><p><strong>Would a 12-minute walkthrough next week be useful?</strong></p><p>Best,<br />Alex</p><div style="margin-top:20px;color:#334155;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">Alex Morgan<br />Founder, Northstar Studio<br />megascout.app</div>',
        status: 'completed',
        listId: 'lst_seed_founders',
        accountKeys: ['g1', 'o1'],
        sendingMode: 'round_robin',
        created: ago(27 * HOUR),
        started: ago(26.5 * HOUR),
        completed: ago(25.5 * HOUR),
        updated: ago(25.5 * HOUR),
        statuses: { 5: 'failed', 11: 'bounced', 19: 'bounced' },
        replyCount: 4,
      },
      {
        id: 'cmp_seed_agency',
        name: 'Agency Partner Program',
        subject: 'A partnership idea for your agency',
        bodyHtml:
          '<p>Hi {{first_name}},</p><p>We are inviting a small group of agencies to become founding partners in our referral program.</p><p>Partners get priority onboarding, co-marketing, and a recurring revenue share. I think {{company}} would be a strong fit for the clients you already serve.</p><p>Could I send over the one-page overview?</p><p>Regards,<br />Alex</p><div style="margin-top:20px;color:#334155;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">Alex Morgan<br />Founder, Northstar Studio<br />megascout.app</div>',
        status: 'completed',
        listId: 'lst_seed_agencies',
        accountKeys: ['g2', 'o1'],
        sendingMode: 'round_robin',
        created: ago(7 * DAY),
        started: ago(6 * DAY + 22 * HOUR),
        completed: ago(6 * DAY + 21 * HOUR),
        updated: ago(6 * DAY + 21 * HOUR),
        statuses: { 4: 'failed', 12: 'bounced' },
        replyCount: 3,
      },
      {
        id: 'cmp_seed_beta',
        name: 'Beta Waitlist Invite',
        subject: "You're in — welcome to the MegaScout beta",
        bodyHtml:
          '<p>Hi {{first_name}},</p><p>Great news: your spot on the MegaScout beta waitlist is ready.</p><p>You can now connect your sending inboxes, bring in a recipient list, and follow every reply from one dashboard. I would love to hear what works for you and what does not.</p><p><a href="https://example.com/beta">Open your beta access</a></p><p>Talk soon,<br />Alex</p><div style="margin-top:20px;color:#334155;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">Alex Morgan<br />Founder, Northstar Studio<br />megascout.app</div>',
        status: 'paused',
        listId: 'lst_seed_beta',
        accountKeys: ['g1', 'g2'],
        sendingMode: 'round_robin',
        created: ago(2 * DAY + 2 * HOUR),
        started: ago(2 * DAY + 1 * HOUR),
        updated: ago(2 * HOUR),
        statuses: { 4: 'bounced', 7: 'pending', 8: 'pending', 9: 'pending', 10: 'pending', 11: 'pending' },
        replyCount: 1,
      },
      {
        id: 'cmp_seed_checkin',
        name: 'February Check-in',
        subject: 'Quick question about your workflow',
        bodyHtml:
          '<p>Hi {{first_name}},</p><p>A few months ago you mentioned that keeping up with replies across several inboxes was a headache.</p><p>Is that still true for {{company}}? I would be happy to show you what we have changed since then — it takes less than 15 minutes.</p><p>Best,<br />Alex</p><div style="margin-top:20px;color:#334155;font-family:Arial,sans-serif;font-size:14px;line-height:1.6">Alex Morgan<br />Founder, Northstar Studio<br />megascout.app</div>',
        status: 'completed',
        listId: 'lst_seed_agencies',
        accountKeys: ['o1'],
        sendingMode: 'single',
        created: ago(15 * DAY),
        started: ago(14 * DAY + 22 * HOUR),
        completed: ago(14 * DAY + 21 * HOUR),
        updated: ago(14 * DAY + 21 * HOUR),
        statuses: { 2: 'failed', 9: 'bounced' },
        replyCount: 2,
      },
      {
        id: 'cmp_seed_enterprise',
        name: 'Enterprise Demo Follow-up',
        subject: 'Can I show you a 12-minute walkthrough?',
        bodyHtml:
          '<p>Hi {{first_name}},</p><p>Thanks for your interest in MegaScout. I would love to show you how a team of five can manage every inbox and every reply without leaving one screen.</p><p>Would Thursday or Friday work for a short walkthrough?</p><p>Best,<br />Alex</p>',
        status: 'draft',
        listId: 'lst_seed_founders',
        accountKeys: ['g1'],
        sendingMode: 'single',
        created: ago(2 * DAY + 3 * HOUR),
        updated: ago(2 * DAY),
        statuses: {},
        replyCount: 0,
        attachments: [{ name: 'megascout-overview.txt', mime: 'text/plain', text: 'MegaScout — every account, every reply, one clear view.\n\nConnect up to 20 inboxes. Paste or upload your list. Send a personal campaign. Follow every reply in one shared inbox.\n' }],
      },
      {
        id: 'cmp_seed_pricing',
        name: 'New Pricing Announcement',
        subject: 'A simpler plan for growing teams',
        bodyHtml:
          '<p>Hi {{first_name}},</p><p>We just simplified our pricing. Teams can now connect up to 20 sending accounts on every plan, with reply tracking included.</p><p>If {{company}} has been thinking about consolidating outbound, this is a good moment to take a look.</p><p>Best,<br />Alex</p>',
        status: 'draft',
        listId: 'lst_seed_beta',
        accountKeys: ['g1', 'g2', 'o1'],
        sendingMode: 'round_robin',
        created: ago(8 * HOUR),
        updated: ago(5 * HOUR),
        statuses: {},
        replyCount: 0,
      },
    ];

    const insertCampaign = db.prepare(
      `INSERT INTO campaigns (id, user_id, name, subject, body_html, status, list_id, account_ids, sending_mode, total_recipients,
         sent_count, failed_count, bounced_count, reply_count, started_at, completed_at, created_at, updated_at, consent_confirmed)
       VALUES (?, 'usr_demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    );
    const insertCampaignRecipient = db.prepare(
      `INSERT INTO campaign_recipients (id, campaign_id, user_id, recipient_id, email, first_name, last_name, status, account_id,
         provider_message_id, error, sent_at, created_at)
       VALUES (?, ?, 'usr_demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const sentAtMap: Record<string, Record<number, string>> = {};
    for (const campaign of campaignSeeds) {
      const people = peopleByList[campaign.listId];
      const total = campaign.status === 'draft' ? 0 : people.length;
      let sent = 0;
      let failed = 0;
      let bounced = 0;
      sentAtMap[campaign.id] = {};

      if (campaign.status !== 'draft') {
        campaign.statuses = campaign.statuses || {};
        people.forEach((_person, index) => {
          const status: string = campaign.statuses[index] || 'sent';
          if (status === 'failed') failed += 1;
          else if (status === 'bounced') bounced += 1;
          else if (status === 'sent') sent += 1;
        });
      }

      insertCampaign.run(
        campaign.id,
        campaign.name,
        campaign.subject,
        campaign.bodyHtml,
        campaign.status,
        campaign.listId,
        JSON.stringify(campaign.accountKeys.map((key) => accountByKey[key].id)),
        campaign.sendingMode,
        total,
        campaign.status === 'draft' && campaign.replyCount === 0 && sent === 0 ? 0 : sent,
        failed,
        bounced,
        campaign.replyCount,
        campaign.started || null,
        campaign.completed || null,
        campaign.created,
        campaign.updated,
      );

      if (campaign.attachments?.length) {
        for (const attachment of campaign.attachments) {
          const content = Buffer.from(attachment.text, 'utf8');
          db.prepare(
            `INSERT INTO campaign_attachments (id, campaign_id, user_id, name, mime_type, size, content_base64, created_at)
             VALUES (?, ?, 'usr_demo', ?, ?, ?, ?, ?)`,
          ).run(newId('att'), campaign.id, attachment.name, attachment.mime, content.length, content.toString('base64'), campaign.created);
        }
      }

      if (campaign.status === 'draft') continue;
      const startedMs = new Date(campaign.started || campaign.created).getTime();

      people.forEach((person, index) => {
        const state = campaign.statuses[index] || 'sent';
        const accountKey = campaign.sendingMode === 'single' ? campaign.accountKeys[0] : campaign.accountKeys[index % campaign.accountKeys.length];
        const account = accountByKey[accountKey];
        const sentAt = new Date(startedMs + index * 4 * MINUTE).toISOString();
        let error: string | null = null;
        if (state === 'failed') error = 'Temporary provider error (421 4.7.0). Try again later.';
        if (state === 'bounced') error = 'Mailbox not found (550 5.1.1)';
        const crId = `cr_seed_${campaign.id.replace('cmp_seed_', '')}_${String(index).padStart(2, '0')}`;
        insertCampaignRecipient.run(
          crId,
          campaign.id,
          person.id,
          person.email,
          person.first_name,
          person.last_name,
          state === 'failed' ? 'failed' : state,
          state === 'pending' ? null : account.id,
          state === 'pending' || state === 'failed' ? null : `seed-${campaign.id}-${index}`,
          error,
          state === 'pending' || state === 'failed' ? null : sentAt,
          campaign.started || campaign.created,
        );
        if (state !== 'pending' && state !== 'failed') sentAtMap[campaign.id][index] = sentAt;
      });
    }

    // Conversations for the seeded replies.
    const q1 = campaignSeeds.find((c) => c.id === 'cmp_seed_q1')!;
    const agency = campaignSeeds.find((c) => c.id === 'cmp_seed_agency')!;
    const beta = campaignSeeds.find((c) => c.id === 'cmp_seed_beta')!;
    const checkin = campaignSeeds.find((c) => c.id === 'cmp_seed_checkin')!;

    const convoIds: Record<string, string> = {};

    convoIds.sarah = seedConvo({
      campaignId: q1.id, listId: q1.listId, recipientIndex: 0, accountKey: 'g1', status: 'unread',
      replyAt: ago(45 * MINUTE),
      campaignSubject: q1.subject,
      campaignBody: q1.bodyHtml, sentAt: sentAtMap[q1.id][0],
      replyText: "Hi Alex,\n\nThis is actually great timing. We have been trying to keep up with replies across four inboxes, and it is becoming a mess.\n\nHow does MegaScout match a reply to the original campaign? Could you send a short overview?\n\nBest,\nSarah",
    });
    convoIds.priya = seedConvo({
      campaignId: q1.id, listId: q1.listId, recipientIndex: 2, accountKey: 'g1', status: 'unread',
      replyAt: ago(3 * HOUR),
      campaignSubject: q1.subject,
      campaignBody: q1.bodyHtml, sentAt: sentAtMap[q1.id][2],
      replyText: "Hi Alex,\n\nThanks for reaching out. A 12-minute walkthrough sounds useful. I am free Tuesday afternoon or Wednesday morning.\n\nDoes either work for you?\n\nPriya",
    });
    convoIds.olivia = seedConvo({
      campaignId: q1.id, listId: q1.listId, recipientIndex: 4, accountKey: 'g1', status: 'needs_attention',
      replyAt: ago(6 * HOUR),
      campaignSubject: q1.subject,
      campaignBody: q1.bodyHtml, sentAt: sentAtMap[q1.id][4],
      replyText: "Hi,\n\nWe are not interested in another outreach tool. Please remove me from your list and do not email me again.\n\nOlivia",
    });
    convoIds.james = seedConvo({
      campaignId: q1.id, listId: q1.listId, recipientIndex: 7, accountKey: 'o1', status: 'replied',
      replyAt: ago(20 * HOUR), repliedAt: ago(19 * HOUR),
      campaignSubject: q1.subject,
      campaignBody: q1.bodyHtml, sentAt: sentAtMap[q1.id][7],
      replyText: "Hi Alex,\n\nInteresting timing. We just hired two SDRs and our shared inbox is already hard to manage. Can you show me how the reply matching works?\n\nJames",
      userReplyText: "Hi James,\n\nThanks for the quick reply — congrats on the new hires. I have attached a few times for a short walkthrough. Reply with whichever works best and I will send an invite.\n\nBest,\nAlex",
    });
    convoIds.marcus = seedConvo({
      campaignId: agency.id, listId: agency.listId, recipientIndex: 1, accountKey: 'o1', status: 'read',
      replyAt: ago(4 * DAY + 12 * HOUR),
      campaignSubject: agency.subject,
      campaignBody: agency.bodyHtml, sentAt: sentAtMap[agency.id][1],
      replyText: "Hi Alex,\n\nWe refer clients to tools like this fairly often. Please send the one-page overview and I will take a look this week.\n\nMarcus",
    });
    convoIds.elena = seedConvo({
      campaignId: agency.id, listId: agency.listId, recipientIndex: 6, accountKey: 'g2', status: 'replied',
      replyAt: ago(4 * DAY + 2 * HOUR), repliedAt: ago(4 * DAY),
      campaignSubject: agency.subject,
      campaignBody: agency.bodyHtml, sentAt: sentAtMap[agency.id][6],
      replyText: "Hi Alex,\n\nA recurring revenue share is appealing. What would the first 90 days look like for a partner? I have attached nothing yet — just want to understand the commitment.\n\nElena",
      userReplyText: "Hi Elena,\n\nGreat question. The first 90 days include a joint onboarding session, a co-branded landing page, and a dedicated partner manager. There is no minimum volume commitment in the first quarter.\n\nWould a 20-minute call help? I can walk through the details.\n\nBest,\nAlex",
    });
    convoIds.nina = seedConvo({
      campaignId: agency.id, listId: agency.listId, recipientIndex: 10, accountKey: 'g2', status: 'read',
      replyAt: ago(3 * DAY + 12 * HOUR),
      campaignSubject: agency.subject,
      campaignBody: agency.bodyHtml, sentAt: sentAtMap[agency.id][10],
      replyText: "Hi Alex,\n\nThanks for the note. Not a fit for us right now, but feel free to check back next quarter.\n\nNina",
    });
    convoIds.daniel = seedConvo({
      campaignId: beta.id, listId: beta.listId, recipientIndex: 2, accountKey: 'g1', status: 'unread',
      replyAt: ago(20 * HOUR),
      campaignSubject: beta.subject,
      campaignBody: beta.bodyHtml, sentAt: sentAtMap[beta.id][2],
      replyText: "Hi Alex,\n\nGot my beta access, thank you. I connected two inboxes this morning and the setup was much easier than I expected. Is there a way to import a CSV with first names yet?\n\nDaniel",
    });
    convoIds.maya = seedConvo({
      campaignId: checkin.id, listId: checkin.listId, recipientIndex: 3, accountKey: 'o1', status: 'replied',
      replyAt: ago(11 * DAY), repliedAt: ago(11 * DAY - 3 * HOUR),
      campaignSubject: checkin.subject,
      campaignBody: checkin.bodyHtml, sentAt: sentAtMap[checkin.id][3],
      replyText: "Hi Alex,\n\nWe solved the inbox problem with a shared alias, so we are not shopping right now. That said, I would be curious to see how reply tracking works for a small team.\n\nMaya",
      userReplyText: "Hi Maya,\n\nGlad you found a workable setup. I would be happy to share a short demo focused on reply tracking. No pressure at all — just let me know if it is worth a look.\n\nBest,\nAlex",
    });
    convoIds.hugo = seedConvo({
      campaignId: checkin.id, listId: checkin.listId, recipientIndex: 8, accountKey: 'o1', status: 'read',
      replyAt: ago(10 * DAY),
      campaignSubject: checkin.subject,
      campaignBody: checkin.bodyHtml, sentAt: sentAtMap[checkin.id][8],
      replyText: "Hi Alex,\n\nStill a headache, yes. We are reviewing tools next month. Send me something I can share with my partners.\n\nHugo",
    });

    db.prepare(
      `INSERT INTO suppressions (id, user_id, email, reason, created_at) VALUES (?, 'usr_demo', ?, 'unsubscribed', ?)`,
    ).run(newId('sup'), peopleByList[q1.listId][4].email, ago(6 * HOUR));

    // Notifications that mirror the most important recent events.
    const insertNotification = db.prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, is_read, created_at) VALUES (?, 'usr_demo', ?, ?, ?, ?, ?, ?)`,
    );
    const notificationRows: [string, string, string, string, number, string][] = [
      ['reply', 'Sarah Chen replied', 'Q1 Product Launch — Founders: "How does MegaScout match a reply to the original campaign?"', `/replies?conversation=${convoIds.sarah}`, 0, ago(45 * MINUTE)],
      ['reply', 'Priya Patel replied', 'Q1 Product Launch — Founders: "A 12-minute walkthrough sounds useful."', `/replies?conversation=${convoIds.priya}`, 0, ago(3 * HOUR)],
      ['account_disconnected', 'sales@northstarhq.com was disconnected', 'MegaScout could not sign in to this inbox. Reconnect it to resume syncing replies.', '/accounts', 0, ago(6 * HOUR)],
      ['reply', 'Daniel Kim replied', 'Beta Waitlist Invite: "Is there a way to import a CSV with first names yet?"', `/replies?conversation=${convoIds.daniel}`, 0, ago(20 * HOUR)],
      ['sending_error', 'Campaign paused', '"Beta Waitlist Invite" was paused after the sending account reached its limit.', `/campaigns/${beta.id}`, 1, ago(2 * HOUR)],
      ['bounce', 'Email bounced', 'Victor Reed bounced for "Q1 Product Launch — Founders" (mailbox not found).', `/campaigns/${q1.id}`, 1, ago(25.6 * HOUR)],
      ['campaign_finished', 'Campaign finished', '"Q1 Product Launch — Founders" was sent to 21 recipients.', `/campaigns/${q1.id}`, 1, ago(25.5 * HOUR)],
      ['reply', 'Olivia Brown replied', 'Q1 Product Launch — Founders: asked to unsubscribe.', `/replies?conversation=${convoIds.olivia}`, 1, ago(6 * HOUR)],
      ['campaign_finished', 'Campaign finished', '"Agency Partner Program" was sent to 16 recipients.', `/campaigns/${agency.id}`, 1, ago(6 * DAY + 21 * HOUR)],
      ['reply', 'Maya Davis replied', 'February Check-in: "I would be curious to see how reply tracking works."', `/replies?conversation=${convoIds.maya}`, 1, ago(11 * DAY)],
    ];
    for (const [type, title, body, link, isRead, createdAt] of notificationRows) {
      insertNotification.run(newId('ntf'), type, title, body, link, isRead, createdAt);
    }
  });

  seed();
  const created = db.prepare('SELECT id FROM users WHERE id = ?').get('usr_demo') as { id: string };
  return created.id;
}

export function demoSummary(): string {
  return truncate('Demo workspace ready', 80);
}
