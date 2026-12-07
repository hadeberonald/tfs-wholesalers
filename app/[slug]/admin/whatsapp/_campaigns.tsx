// app/[slug]/admin/whatsapp/_campaigns.tsx — the Campaigns tab shell.
// Sections are added here as they ship.
'use client';

import { useState } from 'react';
import ContactsView from './_contacts';
import ImportView from './_import';
import SendView from './_send';
import HistoryView from './_history';

const SECTIONS = [
  { key: 'contacts', label: 'Contacts' },
  { key: 'import', label: 'Import' },
  { key: 'send', label: 'Send' },
  { key: 'history', label: 'History' },
] as const;

type Section = (typeof SECTIONS)[number]['key'];

export default function CampaignsTab() {
  const [section, setSection] = useState<Section>('contacts');

  return (
    <div>
      <p className="text-sm text-slate-500 mb-4">
        Numbers the bot has seen, and who has agreed to receive promo messages. Messaging the bot saves a number
        here but is not promo consent — people opt in through the bot menu or an import you confirm.
      </p>

      <div className="flex gap-2 mb-5 overflow-x-auto whitespace-nowrap">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSection(s.key)}
            className={`px-4 py-1.5 rounded-full text-sm border ${
              section === s.key ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'contacts' ? (
        <ContactsView />
      ) : section === 'import' ? (
        <ImportView />
      ) : section === 'send' ? (
        <SendView onSent={() => setSection('history')} />
      ) : (
        <HistoryView />
      )}
    </div>
  );
}
