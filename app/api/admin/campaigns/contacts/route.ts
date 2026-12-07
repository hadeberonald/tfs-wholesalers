import { NextRequest, NextResponse } from 'next/server';
import { authorizeCampaigns, normalizeWaId, escapeRegex } from '@/lib/campaign-api';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;
const MAX_IMPORT = 5000;

// GET /api/admin/campaigns/contacts?filter=all|opted_in|opted_out|not_opted_in&q=&page=1
export async function GET(request: NextRequest) {
  const ctx = await authorizeCampaigns(request, 'whatsapp:read');
  if ('response' in ctx) return ctx.response;
  const { Contact } = ctx.models;

  const sp = request.nextUrl.searchParams;
  const filter = sp.get('filter') || 'all';
  const q = (sp.get('q') || '').trim();
  const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);

  const query: Record<string, any> = {};
  if (filter === 'opted_in') Object.assign(query, { optedIn: true, optedOut: { $ne: true } });
  else if (filter === 'opted_out') query.optedOut = true;
  else if (filter === 'not_opted_in') Object.assign(query, { optedIn: { $ne: true }, optedOut: { $ne: true } });
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    query.$or = [{ waId: rx }, { name: rx }];
  }

  try {
    const [total, eligible, optedOut, matching, contacts] = await Promise.all([
      Contact.countDocuments({}),
      Contact.countDocuments({ optedIn: true, optedOut: { $ne: true } }),
      Contact.countDocuments({ optedOut: true }),
      Contact.countDocuments(query),
      Contact.find(query)
        .sort({ lastSeen: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .select('waId name source optedIn optedOut optInSource lastSeen')
        .lean(),
    ]);

    return NextResponse.json({
      branch: ctx.slug,
      stats: { total, eligible, optedOut, notOptedIn: Math.max(0, total - eligible - optedOut) },
      contacts,
      page,
      pages: Math.max(1, Math.ceil(matching / PAGE_SIZE)),
    });
  } catch (err: any) {
    return NextResponse.json({ error: `Database query failed: ${err.message}`, branch: ctx.slug }, { status: 503 });
  }
}

// POST /api/admin/campaigns/contacts
// Body: { entries: [{ phone, name? }], consentConfirmed: true, consentNote: "where consent came from" }
// Imported people are marked opted in — which is only legitimate if they really
// agreed to promo messages, so the admin must confirm and say how. Anyone who
// has already replied STOP is never re-subscribed by an import.
export async function POST(request: NextRequest) {
  const ctx = await authorizeCampaigns(request, 'whatsapp:write');
  if ('response' in ctx) return ctx.response;
  const { Contact } = ctx.models;

  const body = await request.json().catch(() => ({}));
  const entries: Array<{ phone?: string; name?: string }> = Array.isArray(body.entries) ? body.entries : [];
  const consentNote = String(body.consentNote || '').trim().slice(0, 120);

  if (body.consentConfirmed !== true || !consentNote) {
    return NextResponse.json(
      { error: 'Confirm these people agreed to receive promo messages, and say where that consent came from.' },
      { status: 400 }
    );
  }
  if (entries.length === 0) return NextResponse.json({ error: 'No numbers provided' }, { status: 400 });
  if (entries.length > MAX_IMPORT) {
    return NextResponse.json({ error: `Import at most ${MAX_IMPORT} numbers at a time` }, { status: 400 });
  }

  const byId = new Map<string, string>();
  let invalid = 0;
  for (const e of entries) {
    const waId = normalizeWaId(e?.phone);
    if (!waId) { invalid++; continue; }
    const name = String(e?.name || '').trim().slice(0, 80);
    if (!byId.has(waId) || (!byId.get(waId) && name)) byId.set(waId, name);
  }
  const duplicates = entries.length - invalid - byId.size;

  try {
    const ids = Array.from(byId.keys());
    const stopped = new Set<string>(
      (await Contact.find({ waId: { $in: ids }, optedOut: true }).select('waId').lean()).map((c: any) => c.waId)
    );
    const toWrite = ids.filter((id) => !stopped.has(id));
    const now = new Date();

    if (toWrite.length) {
      await Contact.bulkWrite(
        toWrite.map((waId) => {
          const name = byId.get(waId) || '';
          return {
            updateOne: {
              filter: { waId },
              update: {
                $set: { optedIn: true, optInSource: `import: ${consentNote}`, optInAt: now, ...(name ? { name } : {}) },
                $setOnInsert: { source: 'import', optedOut: false, firstSeen: now, lastSeen: now },
              },
              upsert: true,
            },
          };
        }),
        { ordered: false }
      );
    }

    return NextResponse.json({
      success: true,
      branch: ctx.slug,
      imported: toWrite.length,
      skippedOptedOut: stopped.size,
      invalid,
      duplicates,
    });
  } catch (err: any) {
    return NextResponse.json({ error: `Import failed: ${err.message}`, branch: ctx.slug }, { status: 503 });
  }
}
