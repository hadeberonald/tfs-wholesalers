'use client';

// AppBannerPanel.tsx  (put next to your Hero Banners page.tsx)
//
// The "App Banner" tab: the one clickable banner on the mobile app's home screen (opens Specials).
// Only the picture is editable.

import { useState, useEffect } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadToCloudinary } from '@/lib/cloudinary';

const ASPECT = 377 / 174;

function readImageSize(file: File): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve({ w: img.naturalWidth, h: img.naturalHeight }); };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

export default function AppBannerPanel({ branchName }: { branchName: string }) {
  const [image, setImage]     = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy]       = useState(false);

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/app-banner?all=true');
      if (res.ok) setImage((await res.json()).image || '');
      else toast.error('Failed to load the app banner');
    } catch {
      toast.error('Failed to load the app banner');
    } finally {
      setLoading(false);
    }
  };

  const save = async (next: string) => {
    const res = await fetch('/api/app-banner', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: next }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save');
    }
    setImage(next);
  };

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast.error('Only JPG, PNG and WebP images are allowed'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image must be under 5MB'); return; }

    const size = await readImageSize(file);
    if (size && Math.abs(size.w / size.h - ASPECT) / ASPECT > 0.08) {
      // Not blocked: the app crops to fit. Just make sure they know.
      toast(`This image is ${size.w}×${size.h}. The banner is 377:174, so the edges will be cropped.`, { icon: '⚠️', duration: 6000 });
    }

    try {
      setBusy(true);
      const url = await uploadToCloudinary(file);
      await save(url);
      toast.success('App banner updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const onReset = async () => {
    if (!confirm("Remove this image and go back to the app's default banner?")) return;
    try {
      setBusy(true);
      await save('');
      toast.success('Reset to default');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-orange" />
    </div>
  );

  return (
    <div className="max-w-2xl">
      <p className="text-gray-600 mb-6">
        The promo banner on the mobile app's home screen for {branchName}. Tapping it opens the Specials page.
        Only the picture can be changed. Until you upload one, the app shows its default banner.
      </p>

      <div className="bg-white rounded-xl shadow-sm p-4">
        <div className="relative w-full rounded-2xl overflow-hidden bg-gray-100 border border-gray-200" style={{ aspectRatio: '377 / 174' }}>
          {image ? (
            <img src={image} alt="App banner" className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">App default banner</div>
          )}
          {busy && (
            <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-orange" />
            </div>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-2">Recommended: 1131 × 522px (3× of 377 × 174), JPG, PNG or WebP, under 5MB</p>

        <div className="flex gap-2 mt-4">
          <input type="file" accept="image/png,image/jpeg,image/webp" id="app-banner-upload" className="hidden" disabled={busy} onChange={onPick} />
          <label
            htmlFor="app-banner-upload"
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-brand-orange text-white text-sm cursor-pointer hover:bg-orange-600 transition-colors ${busy ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <Upload className="w-4 h-4" />{image ? 'Replace image' : 'Upload image'}
          </label>
          {image && (
            <button
              type="button" onClick={onReset} disabled={busy}
              className="px-3 py-2 rounded-lg border border-gray-300 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
              title="Use the app's default banner"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}