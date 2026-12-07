import { NextRequest, NextResponse } from 'next/server';
import { authorizeCampaigns } from '@/lib/campaign-api';

export const dynamic = 'force-dynamic';

function toObjectId(id: string) {
  const mongoose = require('mongoose');
  return mongoose.isValidObjectId(id) ? new mongoose.Types.ObjectId(id) : null;
}

// GET /api/admin/campaigns/[id] — campaign, per-status counts, and who failed/was skipped and why
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await authorizeCampaigns(request, 'whatsapp:read');
  if ('response' in ctx) return ctx.response;
  const { Campaign, CampaignRecipient } = ctx.models;

  const { id } = await context.params;
  const _id = toObjectId(id);
  if (!_id) return NextResponse.json({ error: 'Invalid campaign id' }, { status: 400 });

  try {
    const campaign = await Campaign.findById(_id).lean();
    if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });

    const [counts, problems] = await Promise.all([
      CampaignRecipient.aggregate([{ $match: { campaignId: _id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      CampaignRecipient.find({ campaignId: _id, status: { $in: ['failed', 'skipped'] } })
        .select('waId name status errorCode errorMessage')
        .limit(100)
        .lean(),
    ]);
    const byStatus: Record<string, number> = {};
    counts.forEach((c: any) => { byStatus[c._id] = c.n; });

    return NextResponse.json({ campaign: { ...campaign, counts: byStatus }, problems });
  } catch (err: any) {
    return NextResponse.json({ error: `Database query failed: ${err.message}` }, { status: 503 });
  }
}

// POST /api/admin/campaigns/[id]  Body: { action: 'pause' | 'resume' | 'cancel' }
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await authorizeCampaigns(request, 'whatsapp:write');
  if ('response' in ctx) return ctx.response;
  const { Campaign, CampaignRecipient } = ctx.models;

  const { id } = await context.params;
  const _id = toObjectId(id);
  if (!_id) return NextResponse.json({ error: 'Invalid campaign id' }, { status: 400 });

  const { action } = await request.json().catch(() => ({}));

  try {
    if (action === 'pause') {
      const r = await Campaign.updateOne({ _id, status: { $in: ['queued', 'sending'] } }, { $set: { status: 'paused', error: null } });
      if (!r.matchedCount) return NextResponse.json({ error: 'Only a running campaign can be paused' }, { status: 409 });
    } else if (action === 'resume') {
      const r = await Campaign.updateOne({ _id, status: 'paused', error: { $ne: 'preparing' } }, { $set: { status: 'queued', error: null } });
      if (!r.matchedCount) return NextResponse.json({ error: 'Only a paused campaign can be resumed' }, { status: 409 });
    } else if (action === 'cancel') {
      const r = await Campaign.updateOne(
        { _id, status: { $in: ['queued', 'sending', 'paused'] } },
        { $set: { status: 'cancelled', completedAt: new Date() } }
      );
      if (!r.matchedCount) return NextResponse.json({ error: 'This campaign has already finished' }, { status: 409 });
      await CampaignRecipient.updateMany(
        { campaignId: _id, status: 'queued' },
        { $set: { status: 'skipped', errorMessage: 'Campaign cancelled', updatedAt: new Date() } }
      );
    } else {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: `Database update failed: ${err.message}` }, { status: 503 });
  }
}
