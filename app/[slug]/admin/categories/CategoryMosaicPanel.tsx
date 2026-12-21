'use client';

// app/admin/categories/CategoryMosaicPanel.tsx
//
// The "Category Mosaic" tab: the three fixed tiles on the mobile app's home screen.
// Titles and copy are fixed in the app - the ONLY thing editable here is each tile's image.

import { useState, useEffect } from 'react';
import { Upload, Trash2, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { MOSAIC_TILES, type MosaicKey } from '@/lib/category-mosaic';

type Images = Record<MosaicKey, string>;
const EMPTY: Images = { butchery: '', produce: '', deli: '' };

export default function CategoryMosaicPanel({ branchName }: { branchName: string }) {
  const [images, setImages]   = useState<Images>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy]       = useState<MosaicKey | null>(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/category-mosaic?all=true');
      if (!res.ok) { toast.error('Failed to load the mosaic'); return; }
      const data = await res.json();
      const next = { ...EMPTY };
      for (const t of data.tiles || []) if (t.key in next) next[t.key as MosaicKey] = t.image || '';
      setImages(next);
    } catch {
      toast.error('Failed to load the mosaic');
    } finally {
      setLoading(false);
    }
  };

  const save = async (key: MosaicKey, image: string) => {
    const res = await fetch('/api/category-mosaic', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, image }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save');
    }
    setImages((prev) => ({ ...prev, [key]: image }));
  };

  const onPick = async (key: MosaicKey, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Please upload an image file'); return; }
    if (file.size > 5 * 1024 * 1024)     { toast.error('Image must be less than 5MB'); return; }
    try {
      setBusy(key);
      const url = await uploadToCloudinary(file);
      await save(key, url);
      toast.success('Image updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(null);
    }
  };

  const onReset = async (key: MosaicKey) => {
    if (!confirm('Remove this image and go back to the app\'s default photo?')) return;
    try {
      setBusy(key);
      await save(key, '');
      toast.success('Reset to default');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-orange" />
    </div>
  );

  return (
    <div>
      <p className="text-gray-600 mb-6">
        The three photo tiles on the mobile app's home screen for {branchName}. The titles and wording are fixed in the app;
        you can only change each tile's image. Until you upload one, the app shows its default photo.
      </p>

      <div className="grid gap-6 md:grid-cols-3">
        {MOSAIC_TILES.map((t) => {
          const img = images[t.key];
          const isBusy = busy === t.key;
          const inputId = `mosaic-${t.key}`;
          return (
            <div key={t.key} className="bg-white rounded-xl shadow-sm p-4">
              <div className="flex items-baseline justify-between mb-3">
                <h3 className="font-semibold text-brand-black">{t.title}</h3>
                <span className="text-xs text-gray-500">{t.position}</span>
              </div>

              {/* Preview, in the tile's real proportions, with the app's overlay */}
              <div
                className="relative w-full rounded-2xl overflow-hidden bg-gray-100 border border-gray-200"
                style={{ aspectRatio: t.aspect, maxHeight: 420 }}
              >
                {img ? (
                  <img src={img} alt={t.title} className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-400 px-4 text-center">
                    App default photo
                  </div>
                )}
                <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, #000 100%)' }} />
                <div className="absolute left-3 right-3 bottom-3 text-white">
                  <div className="font-bold text-base leading-tight">{t.title}</div>
                  <div className="text-xs leading-snug opacity-90">{t.blurb}</div>
                  <span className="inline-flex items-center gap-1 mt-2 px-3 py-1 rounded-full bg-brand-orange text-[11px] font-medium">
                    View all <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
                {isBusy && (
                  <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-orange" />
                  </div>
                )}
              </div>

              <p className="text-xs text-gray-500 mt-2">{t.sizeHint}</p>

              <div className="flex gap-2 mt-3">
                <input type="file" accept="image/*" id={inputId} className="hidden" disabled={isBusy} onChange={(e) => onPick(t.key, e)} />
                <label
                  htmlFor={inputId}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-brand-orange text-white text-sm cursor-pointer hover:bg-orange-600 transition-colors ${isBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <Upload className="w-4 h-4" />{img ? 'Replace image' : 'Upload image'}
                </label>
                {img && (
                  <button
                    type="button" onClick={() => onReset(t.key)} disabled={isBusy}
                    className="px-3 py-2 rounded-lg border border-gray-300 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                    title="Use the app's default photo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}