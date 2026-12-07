// app/[slug]/admin/whatsapp/_campaigns.tsx — the Campaigns tab shell.
// Sections are added here as they ship (Contacts first).
'use client';

import ContactsView from './_contacts';

export default function CampaignsTab() {
  return (
    <div>
      <p className="text-sm text-slate-500 mb-5">
        Numbers the bot has seen, and who has agreed to receive promo messages. Messaging the bot saves a number
        here but is not promo consent — people opt in through the bot menu or an import you confirm.
      </p>
      <ContactsView />
    </div>
  );
}
