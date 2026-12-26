export type NotificationSettings = {
  replies: boolean;
  bounces: boolean;
  accountIssues: boolean;
  campaignUpdates: boolean;
  sendingErrors: boolean;
};

export type UserSettings = {
  notifications: NotificationSettings;
};

export const DEFAULT_SETTINGS: UserSettings = {
  notifications: {
    replies: true,
    bounces: true,
    accountIssues: true,
    campaignUpdates: true,
    sendingErrors: true,
  },
};

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  signature: string;
  settings: UserSettings;
  createdAt: string;
};

export type AccountDTO = {
  id: string;
  provider: string;
  email: string;
  displayName: string;
  status: 'active' | 'disconnected' | 'error' | string;
  health: 'healthy' | 'warning' | 'error' | string;
  dailyLimit: number;
  hourlyLimit: number;
  sentToday: number;
  sentHour: number;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
  needsReauth?: boolean;
  isDemo: boolean;
};

export type RecipientInput = {
  email: string;
  first_name?: string;
  last_name?: string;
  company?: string;
};

export type RecipientDTO = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  company: string;
};

export type RecipientListSummary = {
  id: string;
  name: string;
  total: number;
  createdAt: string;
  updatedAt: string;
};

export type RecipientListDetail = RecipientListSummary & {
  recipients: RecipientDTO[];
};

export type CampaignSummary = {
  id: string;
  name: string;
  subject: string;
  status: 'draft' | 'sending' | 'paused' | 'cancelled' | 'completed' | 'failed' | string;
  listId: string | null;
  listName: string | null;
  accountIds: string[];
  accountEmails: string[];
  sendingMode: string;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  bouncedCount: number;
  replyCount: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CampaignRecipientDTO = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  accountId: string | null;
  accountEmail: string | null;
  error: string | null;
  sentAt: string | null;
};

export type CampaignAttachmentDTO = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  contentBase64: string;
};

export type CampaignDetail = CampaignSummary & {
  bodyHtml: string;
  consentConfirmed: boolean;
  recipients: CampaignRecipientDTO[];
  attachments: CampaignAttachmentDTO[];
};

export type ConversationStatus = 'unread' | 'read' | 'replied' | 'needs_attention';

export type ConversationSummary = {
  id: string;
  contactEmail: string;
  contactName: string;
  subject: string;
  status: ConversationStatus;
  lastMessageAt: string;
  campaignId: string | null;
  campaignName: string | null;
  accountId: string | null;
  accountEmail: string | null;
  accountProvider: string | null;
  preview: string;
};

export type ConversationMessageDTO = {
  id: string;
  direction: 'inbound' | 'outbound' | string;
  fromEmail: string;
  toEmail: string;
  accountId: string | null;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  createdAt: string;
};

export type ConversationDetail = ConversationSummary & {
  messages: ConversationMessageDTO[];
};

export type NotificationDTO = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  isRead: boolean;
  createdAt: string;
};

export type DashboardData = {
  stats: {
    connectedAccounts: number;
    activeAccounts: number;
    totalRecipients: number;
    totalCampaigns: number;
    sent: number;
    failed: number;
    bounced: number;
    replies: number;
    unreadReplies: number;
  };
  activity: { date: string; label: string; sent: number; replies: number }[];
  breakdown: { name: string; value: number; color: string }[];
  recentCampaigns: CampaignSummary[];
  recentConversations: ConversationSummary[];
  accounts: AccountDTO[];
};
