import { NextResponse } from 'next/server';
import { errorResponse, requireUser } from '@/lib/auth';
import { ACCOUNT_LIMIT, listAccountRows, toAccountDTO } from '@/lib/accounts';
import { oauthConfigured } from '@/lib/oauth';

export async function GET() {
  try {
    const user = await requireUser();
    const accounts = listAccountRows(user.id).map(toAccountDTO);
    return NextResponse.json({
      accounts,
      limit: ACCOUNT_LIMIT,
      oauth: { gmail: oauthConfigured('gmail'), outlook: oauthConfigured('outlook') },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
