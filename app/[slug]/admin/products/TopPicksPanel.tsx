'use client';

// app/admin/products/TopPicksPanel.tsx   (the "Top Picks" tab of the Products page)
//
// "Top picks for you" - the coloured product cards at the top of the mobile app's home screen.
// Pick up to 15 products and give each a TRANSPARENT product photo (cut-out) for the gradient cards.

import { useState, useEffect, useRef } from 'react';
import { Plus, Trash2, Upload, X, Search, MoveUp, MoveDown, Eye, EyeOff, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { hasTransparency } from '@/lib/image-transparency';
import { MAX_TOP_PICKS } from '@/lib/top-picks';

interface ProductSummary {
  _id: string;
  name: string;
  sku?: string;
  images?: string[];
  price?: number;
  stockLevel?: number;
  active?: boolean;
}

interface TopPick {
  _id: string;
  productId: string;
  image: string;
  order: number;
  active: boolean;
  product: ProductSummary | null;
}

// The app's card background (135deg, orange -> black) so the preview shows exactly how the cut-out will look.
const CARD_BG = 'linear-gradient(135deg, #ff5400 0%, #000000 100%)';

const checker =
  'repeating-conic-gradient(#e5e7eb 0% 25%, #ffffff 0% 50%) 50% / 16px 16px';

export default function TopPicksPanel({ branchName }: { branchName: string }) {
  const [picks, setPicks]       = useState<TopPick[]>([]);
  const [loading, setLoading]   = useState(true);
  const [busyId, setBusyId]     = useState<string | null>(null);

  // add-modal state
  const [showModal, setShowModal]   = useState(false);
  const [query, setQuery]           = useState('');
  const [results, setResults]       = useState<ProductSummary[]>([]);
  const [searching, setSearching]   = useState(false);
  const [chosen, setChosen]         = useState<ProductSummary | null>(null);
  const [image, setImage]           = useState('');
  const [uploading, setUploading]   = useState(false);
  const [saving, setSaving]         = useState(false);
  const replaceTarget = useRef<TopPick | null>(null);

  useEffect(() => { fetchPicks(); }, []);

  // debounce product search
  useEffect(() => {
    if (!showModal || chosen) return;
    const q = query.trim();
    if (q.length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      try {
        setSearching(true);
        const res = await fetch(`/api/products?all=true&search=${encodeURIComponent(q)}&limit=20`);
        if (res.ok) setResults((await res.json()).products || []);
      } catch { /* leave results empty */ }
      finally { setSearching(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [query, showModal, chosen]);

  const fetchPicks = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/top-picks?all=true');
      if (res.ok) setPicks((await res.json()).topPicks || []);
      else toast.error('Failed to load top picks');
    } catch {
      toast.error('Failed to load top picks');
    } finally {
      setLoading(false);
    }
  };

  /** Validates + uploads; returns the URL or null (after showing a toast). */
  const uploadTransparent = async (file: File): Promise<string | null> => {
    if (!['image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please use a PNG or WebP with a transparent background (JPGs cannot be transparent)');
      return null;
    }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image must be less than 5MB'); return null; }

    const transparent = await hasTransparency(file);
    if (transparent === null) { toast.error('Could not read that image'); return null; }
    if (!transparent) {
      toast.error('This image has no transparent background. Remove the background first, then upload the cut-out as a PNG.');
      return null;
    }
    return uploadToCloudinary(file);
  };

  const onPickNew = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setUploading(true);
      const url = await uploadTransparent(file);
      if (url) { setImage(url); toast.success('Uploaded'); }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const onReplace = async (pick: TopPick, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setBusyId(pick._id);
      const url = await uploadTransparent(file);
      if (!url) return;
      await put(pick._id, { image: url });
      toast.success('Image updated');
      fetchPicks();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyId(null);
    }
  };

  const put = async (id: string, body: object) => {
    const res = await fetch(`/api/top-picks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save');
    }
  };

  const closeModal = () => {
    setShowModal(false); setQuery(''); setResults([]); setChosen(null); setImage('');
  };

  const handleCreate = async () => {
    if (!chosen || !image) return;
    try {
      setSaving(true);
      const res = await fetch('/api/top-picks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: chosen._id, image }),
      });
      if (res.ok) {
        toast.success('Added to top picks');
        closeModal();
        fetchPicks();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to add');
      }
    } catch {
      toast.error('An error occurred');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: TopPick) => {
    try {
      setBusyId(p._id);
      await put(p._id, { active: !p.active });
      toast.success(p.active ? 'Hidden from the app' : 'Shown in the app');
      fetchPicks();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update');
    } finally {
      setBusyId(null);
    }
  };

  const move = async (index: number, dir: -1 | 1) => {
    const other = index + dir;
    if (other < 0 || other >= picks.length) return;
    const a = picks[index], b = picks[other];
    try {
      setBusyId(a._id);
      // Swap by position so it works even if two picks ever share an order value.
      await Promise.all([put(a._id, { order: other + 1 }), put(b._id, { order: index + 1 })]);
      fetchPicks();
    } catch {
      toast.error('Failed to reorder');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (p: TopPick) => {
    if (!confirm(`Remove "${p.product?.name ?? 'this product'}" from top picks?`)) return;
    try {
      const res = await fetch(`/api/top-picks/${p._id}`, { method: 'DELETE' });
      if (res.ok) { toast.success('Removed'); fetchPicks(); }
      else { const d = await res.json().catch(() => ({})); toast.error(d.error || 'Failed to remove'); }
    } catch { toast.error('An error occurred'); }
  };

  const takenIds = new Set(picks.map((p) => p.productId?.toString()));
  const atMax = picks.length >= MAX_TOP_PICKS;

  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-orange" />
    </div>
  );

  return (
    <div>
      <div>
        <div className="flex justify-between items-center mb-6 gap-4">
          <p className="text-gray-600">
            The coloured "Top picks for you" cards on the mobile app's home screen for {branchName}.
            Each needs a transparent product photo. {picks.length}/{MAX_TOP_PICKS} used.
          </p>
          <button
            onClick={() => setShowModal(true)}
            disabled={atMax}
            className="flex items-center space-x-2 bg-brand-orange text-white px-6 py-3 rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            title={atMax ? `Maximum of ${MAX_TOP_PICKS} reached` : undefined}
          >
            <Plus className="w-5 h-5" /><span>Add Top Pick</span>
          </button>
        </div>

        {picks.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center">
            <Star className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No top picks yet</h3>
            <p className="text-gray-600 mb-6">The "Top picks for you" section stays hidden in the app until you add at least one.</p>
            <button onClick={() => setShowModal(true)} className="btn-primary">Add Top Pick</button>
          </div>
        ) : (
          <div className="space-y-2">
            {picks.map((p, i) => {
              const outOfStock = p.product && (p.product.stockLevel ?? 0) <= 0;
              return (
                <div key={p._id} className="flex items-center justify-between p-4 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-center space-x-4 flex-1 min-w-0">
                    <div className="flex flex-col">
                      <button onClick={() => move(i, -1)} disabled={i === 0 || !!busyId} className="p-1 hover:bg-gray-100 rounded disabled:opacity-30"><MoveUp className="w-4 h-4" /></button>
                      <button onClick={() => move(i, 1)} disabled={i === picks.length - 1 || !!busyId} className="p-1 hover:bg-gray-100 rounded disabled:opacity-30"><MoveDown className="w-4 h-4" /></button>
                    </div>
                    <span className="w-6 text-center text-sm font-semibold text-gray-400">{i + 1}</span>

                    <div className="relative w-20 h-24 rounded-xl overflow-hidden flex-shrink-0" style={{ background: CARD_BG }}>
                      <img src={p.image} alt="" className="absolute inset-0 w-full h-full object-contain p-2" />
                      {!p.active && <div className="absolute inset-0 bg-black/50 flex items-center justify-center"><EyeOff className="w-5 h-5 text-white" /></div>}
                      {busyId === p._id && <div className="absolute inset-0 bg-white/50 flex items-center justify-center"><div className="animate-spin rounded-full h-5 w-5 border-b-2 border-brand-orange" /></div>}
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-semibold text-brand-black truncate">{p.product?.name ?? 'Product removed'}</h3>
                      <div className="flex items-center gap-2 flex-wrap mt-1">
                        {p.product?.sku && <span className="text-xs text-gray-500">{p.product.sku}</span>}
                        {!p.active && <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-600 rounded">Hidden</span>}
                        {!p.product && <span className="text-xs px-2 py-0.5 bg-red-100 text-red-700 rounded">Product deleted - not shown in app</span>}
                        {outOfStock && <span className="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded">Out of stock - hidden in app for now</span>}
                        {p.product && p.product.active === false && <span className="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded">Product inactive - hidden in app</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1">
                    <button onClick={() => toggleActive(p)} disabled={busyId === p._id} className="p-2 hover:bg-gray-100 rounded-lg" title={p.active ? 'Hide from app' : 'Show in app'}>
                      {p.active ? <Eye className="w-5 h-5 text-green-600" /> : <EyeOff className="w-5 h-5 text-gray-400" />}
                    </button>
                    <input type="file" accept="image/png,image/webp" id={`replace-${p._id}`} className="hidden" onChange={(e) => onReplace(p, e)} disabled={busyId === p._id} />
                    <label htmlFor={`replace-${p._id}`} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer" title="Replace transparent image">
                      <Upload className="w-5 h-5" />
                    </label>
                    <button onClick={() => remove(p)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg" title="Remove"><Trash2 className="w-5 h-5" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Add modal ── */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-2xl font-bold text-brand-black">Add Top Pick</h2>
                <button onClick={closeModal} className="p-1 hover:bg-gray-100 rounded"><X className="w-5 h-5" /></button>
              </div>

              <div className="p-6 space-y-6">
                {/* 1. Product */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">1. Product *</label>
                  {chosen ? (
                    <div className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{chosen.name}</p>
                        {chosen.sku && <p className="text-xs text-gray-500">{chosen.sku}</p>}
                      </div>
                      <button onClick={() => setChosen(null)} className="text-sm text-brand-orange hover:underline ml-3">Change</button>
                    </div>
                  ) : (
                    <>
                      <div className="relative">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text" value={query} autoFocus
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder="Search by name, SKU or barcode…"
                          className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent"
                        />
                      </div>
                      <div className="mt-2 max-h-56 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-lg">
                        {searching && <p className="p-3 text-sm text-gray-500">Searching…</p>}
                        {!searching && query.trim().length >= 2 && results.length === 0 && <p className="p-3 text-sm text-gray-500">No products found</p>}
                        {!searching && query.trim().length < 2 && <p className="p-3 text-sm text-gray-400">Type at least 2 characters</p>}
                        {results.map((r) => {
                          const taken = takenIds.has(r._id);
                          return (
                            <button
                              key={r._id} disabled={taken}
                              onClick={() => setChosen(r)}
                              className="w-full flex items-center gap-3 p-2 text-left hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {r.images?.[0]
                                ? <img src={r.images[0]} alt="" className="w-10 h-10 object-cover rounded" />
                                : <div className="w-10 h-10 bg-gray-100 rounded" />}
                              <span className="flex-1 min-w-0">
                                <span className="block text-sm font-medium truncate">{r.name}</span>
                                {r.sku && <span className="block text-xs text-gray-500">{r.sku}</span>}
                              </span>
                              {taken && <span className="text-xs text-gray-500">Already added</span>}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                {/* 2. Transparent image */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">2. Transparent product image *</label>
                  <div className="flex gap-4 items-start">
                    <div className="relative w-32 h-40 rounded-2xl overflow-hidden flex-shrink-0" style={{ background: image ? CARD_BG : checker }}>
                      {image
                        ? <img src={image} alt="Preview" className="absolute inset-0 w-full h-full object-contain p-3" />
                        : <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-400 text-center px-2">Preview on the app's card colour</div>}
                    </div>
                    <div className="flex-1">
                      <input type="file" accept="image/png,image/webp" id="top-pick-upload" onChange={onPickNew} disabled={uploading} className="hidden" />
                      <label
                        htmlFor="top-pick-upload"
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-dashed border-gray-300 text-sm text-gray-700 cursor-pointer hover:border-brand-orange transition-colors ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <Upload className="w-4 h-4" />{uploading ? 'Uploading…' : image ? 'Replace image' : 'Upload image'}
                      </label>
                      <p className="text-xs text-gray-500 mt-2">
                        PNG or WebP with the background removed (a cut-out of the product), e.g. 800×1000px.
                        Images with a solid background are rejected, because they would show as a box on the orange card.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex space-x-3 pt-2">
                  <button type="button" onClick={closeModal} className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors">Cancel</button>
                  <button
                    type="button" onClick={handleCreate}
                    disabled={!chosen || !image || saving || uploading}
                    className="flex-1 px-6 py-3 bg-brand-orange text-white rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? 'Saving…' : 'Add'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}