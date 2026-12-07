// lib/campaign-api.ts — shared helpers for the /api/admin/campaigns/* routes.
//
// Campaign data lives in each branch's own bot database (same idea as
// bot-messages / promo-files). Only Vryheid has Campaigns for now, so every other
// branch gets a clear "not enabled yet" answer instead of touching anyone's data.
//
// IMPORTANT: never `import mongoose` at the top of a file here — see the long
// comment in app/api/admin/bot-messages/route.ts. mongoose is always reached
// through require(), same as the bot's own files.

import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { requirePermission } from '@/lib/with-permission';
import clientPromise from '@/lib/mongodb';

export type CampaignModels = { Contact: any; Campaign: any; CampaignRecipient: any };
type ModelsResult = { models: CampaignModels } | { error: string };

const connections: Record<string, Promise<any>> = {};

export async function getCampaignModels(slug: string): Promise<ModelsResult> {
  if (slug !== 'vryheid') {
    return { error: `Campaigns aren't enabled for "${slug}" yet` };
  }
  try {
    const mongoose = require('mongoose');
    const uri = process.env.WHATSAPP_MONGODB_URI_3;
    if (!uri) return { error: 'WHATSAPP_MONGODB_URI_3 is not set' };

    const { schema: contactSchema } = require('../whatsapp-bot-branch3/src/models/contactSchema');
    const { schema: campaignSchema } = require('../whatsapp-bot-branch3/src/models/campaignSchema');
    const { schema: recipientSchema } = require('../whatsapp-bot-branch3/src/models/campaignRecipientSchema');

    if (!connections[slug]) {
      const conn = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10000 });
      connections[slug] = conn.asPromise().then(() => conn);
      connections[slug].catch(() => { delete connections[slug]; });
    }
    const conn = await connections[slug];

    return {
      models: {
        Contact: conn.models.Contact || conn.model('Contact', contactSchema),
        Campaign: conn.models.Campaign || conn.model('Campaign', campaignSchema),
        CampaignRecipient: conn.models.CampaignRecipient || conn.model('CampaignRecipient', recipientSchema),
      },
    };
  } catch (err: any) {
    return { error: `Campaign data for "${slug}" isn't available yet (${err.message})` };
  }
}

async function getBranchSlug(branchId: ObjectId | null): Promise<string | null> {
  if (!branchId) return null;
  const client = await clientPromise;
  const db = client.db('tfs-wholesalers');
  const branch = await db.collection('branches').findOne({ _id: branchId });
  return branch?.slug ?? null;
}

export type CampaignContext =
  | { response: NextResponse }
  | { auth: { userId: string; isSuperAdmin: boolean }; slug: string; models: CampaignModels };

/**
 * Authenticates, resolves the caller's branch (their own, or ?branch= for
 * super-admins) and opens that branch's campaign collections.
 */
export async function authorizeCampaigns(
  request: NextRequest,
  permission: 'whatsapp:read' | 'whatsapp:write'
): Promise<CampaignContext> {
  const auth = await requirePermission(permission);
  if ('error' in auth) {
    return { response: NextResponse.json({ error: auth.error }, { status: auth.status }) };
  }

  const slug = auth.isSuperAdmin
    ? request.nextUrl.searchParams.get('branch')
    : await getBranchSlug(auth.branchId);

  if (!slug) {
    return {
      response: NextResponse.json(
        { error: auth.isSuperAdmin ? 'Pass ?branch=vryheid' : 'No branch found for this account' },
        { status: 400 }
      ),
    };
  }

  const result = await getCampaignModels(slug);
  if ('error' in result) {
    return { response: NextResponse.json({ error: result.error, branch: slug }, { status: 503 }) };
  }
  return { auth: { userId: auth.userId, isSuperAdmin: auth.isSuperAdmin }, slug, models: result.models };
}

/** Digits-only WhatsApp id. Assumes South Africa (27) for local-looking numbers. */
export function normalizeWaId(raw: unknown): string | null {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^0\d{9}$/.test(d)) d = '27' + d.slice(1);
  else if (/^[6-8]\d{8}$/.test(d)) d = '27' + d;
  if (d.startsWith('27') && d.length !== 11) return null;
  if (!/^\d{10,15}$/.test(d)) return null;
  return d;
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const MAX_AUDIENCE = parseInt(process.env.CAMPAIGN_MAX_RECIPIENTS || '1000', 10);
