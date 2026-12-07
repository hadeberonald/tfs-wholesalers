import { NextRequest, NextResponse } from 'next/server';
import { authorizeCampaigns } from '@/lib/campaign-api';

export const dynamic = 'force-dynamic';

// Which env vars hold each branch's WhatsApp Business Account id + access token.
const BRANCH_ENV: Record<string, { waba?: string; token?: string; wabaVar: string }> = {
  vryheid: {
    waba: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID_3,
    token: process.env.WHATSAPP_TOKEN_3,
    wabaVar: 'WHATSAPP_BUSINESS_ACCOUNT_ID_3',
  },
};

function describeTemplate(t: any) {
  const comps: any[] = Array.isArray(t.components) ? t.components : [];
  let headerFormat: 'NONE' | 'DOCUMENT' | 'IMAGE' = 'NONE';
  let bodyText = '';
  const quickReplies: { index: number; text: string }[] = [];
  let supported = true;
  let reason = '';
  const unsupported = (r: string) => { if (supported) { supported = false; reason = r; } };

  if (t.parameter_format === 'NAMED') unsupported('Uses named variables');

  for (const c of comps) {
    switch (c.type) {
      case 'HEADER':
        if (c.format === 'DOCUMENT' || c.format === 'IMAGE') headerFormat = c.format;
        else if (c.format === 'TEXT') { if (/\{\{/.test(c.text || '')) unsupported('Header text has a variable'); }
        else unsupported(`${c.format} headers aren't supported yet`);
        break;
      case 'BODY':
        bodyText = c.text || '';
        break;
      case 'FOOTER':
        break;
      case 'BUTTONS':
        (c.buttons || []).forEach((b: any, i: number) => {
          if (b.type === 'QUICK_REPLY') quickReplies.push({ index: i, text: b.text });
          else if (b.type === 'URL') { if (/\{\{/.test(b.url || '')) unsupported('A button link has a variable'); }
          else if (b.type !== 'PHONE_NUMBER') unsupported(`${b.type} buttons aren't supported yet`);
        });
        break;
      default:
        unsupported(`${c.type} templates aren't supported yet`);
    }
  }

  const bodyVarCount = new Set(bodyText.match(/\{\{\d+\}\}/g) || []).size;
  if (bodyVarCount > 1) unsupported('More than one body variable');

  const stop = quickReplies.find((q) => /stop|unsubscrib|opt.?out/i.test(q.text));

  return {
    name: t.name,
    language: t.language,
    category: t.category,
    headerFormat,
    bodyText,
    bodyVarCount,
    quickReplies,
    stopButtonIndex: stop ? stop.index : null,
    supported,
    reason,
  };
}

// GET /api/admin/campaigns/templates
// Lists the branch's APPROVED templates straight from Meta, with what each one
// needs (attachment? name variable? stop button?) so the page can build the send.
export async function GET(request: NextRequest) {
  const ctx = await authorizeCampaigns(request, 'whatsapp:read');
  if ('response' in ctx) return ctx.response;

  const env = BRANCH_ENV[ctx.slug];
  if (!env?.waba || !env?.token) {
    return NextResponse.json(
      { error: `${env?.wabaVar || 'The WhatsApp Business Account id'} isn't set on the server yet`, branch: ctx.slug },
      { status: 503 }
    );
  }

  const version = process.env.GRAPH_API_VERSION_3 || process.env.GRAPH_API_VERSION || 'v20.0';
  const url =
    `https://graph.facebook.com/${version}/${env.waba}/message_templates` +
    `?fields=name,language,status,category,parameter_format,components&limit=100`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${env.token}` }, signal: controller.signal });
    clearTimeout(timer);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { error: `Meta refused the template request: ${data?.error?.message || res.status}`, branch: ctx.slug },
        { status: 502 }
      );
    }
    const templates = (data.data || [])
      .filter((t: any) => t.status === 'APPROVED')
      .map(describeTemplate);
    return NextResponse.json({ branch: ctx.slug, templates });
  } catch (err: any) {
    return NextResponse.json({ error: `Couldn't reach Meta: ${err.message}`, branch: ctx.slug }, { status: 502 });
  }
}
