import { NextRequest, NextResponse } from 'next/server';
import { authorizeCampaigns, normalizeWaId, MAX_AUDIENCE } from '@/lib/campaign-api';

export const dynamic = 'force-dynamic';

// GET /api/admin/campaigns — most recent campaigns with per-status counts
export async function GET(request: NextRequest) {
  const ctx = await authorizeCampaigns(request, 'whatsapp:read');
  if ('response' in ctx) return ctx.response;
  const { Campaign, CampaignRecipient } = ctx.models;

  try {
    const campaigns = await Campaign.find({ error: { $ne: 'preparing' } }).sort({ createdAt: -1 }).limit(30).lean();
    const counts = await CampaignRecipient.aggregate([
      { $match: { campaignId: { $in: campaigns.map((c: any) => c._id) } } },
      { $group: { _id: { c: '$campaignId', s: '$status' }, n: { $sum: 1 } } },
    ]);

    const byCampaign: Record<string, Record<string, number>> = {};
    for (const row of counts) {
      const id = String(row._id.c);
      (byCampaign[id] ||= {})[row._id.s] = row.n;
    }

    return NextResponse.json({
      branch: ctx.slug,
      campaigns: campaigns.map((c: any) => ({ ...c, counts: byCampaign[String(c._id)] || {} })),
    });
  } catch (err: any) {
    return NextResponse.json({ error: `Database query failed: ${err.message}`, branch: ctx.slug }, { status: 503 });
  }
}

// POST /api/admin/campaigns
// mode "test": sends to one number (ignores opt-in — it's the admin's own phone).
// mode "audience": sends to every opted-in, not-opted-out contact; the client
// must echo back the count it showed the admin (expectedCount) so a stale
// screen can never trigger a bigger send than the one that was confirmed.
export async function POST(request: NextRequest) {
  const ctx = await authorizeCampaigns(request, 'whatsapp:write');
  if ('response' in ctx) return ctx.response;
  const { Contact, Campaign, CampaignRecipient } = ctx.models;

  const b = await request.json().catch(() => ({}));
  const templateName = String(b.templateName || '');
  const language = String(b.language || '');
  const headerFormat = ['NONE', 'DOCUMENT', 'IMAGE'].includes(b.headerFormat) ? b.headerFormat : 'NONE';
  const bodyVarCount = b.bodyVarCount === 1 ? 1 : 0;
  const stopButtonIndex = Number.isInteger(b.stopButtonIndex) && b.stopButtonIndex >= 0 && b.stopButtonIndex <= 9 ? b.stopButtonIndex : null;
  const mode = b.mode === 'test' ? 'test' : 'audience';

  if (!/^[a-z0-9_]{1,512}$/.test(templateName)) return NextResponse.json({ error: 'Invalid template name' }, { status: 400 });
  if (!/^[a-z]{2,3}(_[A-Za-z]{2})?$/.test(language)) return NextResponse.json({ error: 'Invalid template language' }, { status: 400 });

  let documentUrl: string | null = null;
  let documentFilename: string | null = null;
  if (headerFormat !== 'NONE') {
    try {
      const u = new URL(String(b.documentUrl || ''));
      if (u.protocol !== 'https:' || u.hostname !== 'res.cloudinary.com') throw new Error('bad host');
      documentUrl = u.toString();
    } catch {
      return NextResponse.json({ error: 'This template needs an attachment — upload it first' }, { status: 400 });
    }
    documentFilename = String(b.documentFilename || 'brochure.pdf').slice(0, 120);
  }

  const name = (String(b.name || '').trim() || `${templateName} ${new Date().toISOString().slice(0, 10)}`).slice(0, 120);

  let recipients: { waId: string; name: string | null }[] = [];
  if (mode === 'test') {
    const waId = normalizeWaId(b.testNumber);
    if (!waId) return NextResponse.json({ error: 'Enter a valid test number' }, { status: 400 });
    const known = await Contact.findOne({ waId }).select('name').lean();
    recipients = [{ waId, name: known?.name || null }];
  } else {
    const contacts = await Contact.find({ optedIn: true, optedOut: { $ne: true } }).select('waId name').lean();
    if (contacts.length === 0) {
      return NextResponse.json({ error: 'There are no opted-in contacts to send to yet' }, { status: 400 });
    }
    if (contacts.length > MAX_AUDIENCE) {
      return NextResponse.json(
        { error: `That's ${contacts.length} contacts — the limit per campaign is ${MAX_AUDIENCE} (Meta also caps how many people you can message per day).` },
        { status: 400 }
      );
    }
    if (b.expectedCount !== contacts.length) {
      return NextResponse.json(
        { error: `The audience changed (now ${contacts.length} contacts) — refresh and confirm again`, count: contacts.length },
        { status: 409 }
      );
    }
    recipients = contacts.map((c: any) => ({ waId: c.waId, name: c.name || null }));
  }

  // Created "paused/preparing" so the sender can't see a half-filled campaign; flipped to queued below.
  const campaign = await Campaign.create({
    name: mode === 'test' ? `TEST — ${name}` : name,
    templateName,
    language,
    headerFormat,
    documentUrl,
    documentFilename,
    bodyVarCount,
    stopButtonIndex,
    isTest: mode === 'test',
    status: 'paused',
    error: 'preparing',
    createdBy: ctx.auth.userId,
  });

  try {
    for (let i = 0; i < recipients.length; i += 1000) {
      await CampaignRecipient.insertMany(
        recipients.slice(i, i + 1000).map((r) => ({ campaignId: campaign._id, waId: r.waId, name: r.name, status: 'queued' }))
      );
    }
    await Campaign.updateOne({ _id: campaign._id }, { $set: { status: 'queued', error: null } });
  } catch (err: any) {
    await CampaignRecipient.deleteMany({ campaignId: campaign._id });
    await Campaign.deleteOne({ _id: campaign._id });
    return NextResponse.json({ error: `Could not queue the campaign: ${err.message}` }, { status: 503 });
  }

  return NextResponse.json({ success: true, branch: ctx.slug, campaignId: String(campaign._id), recipients: recipients.length });
}
