'use client';

// app/admin/categories/AppCategoriesPanel.tsx
//
// The "App Categories" tab of the categories admin page: manages the tiles of the
// mobile app's home-screen strip. Each tile = a SQUARE image + a 1-2 word label
// (+ optionally the real category it opens).

import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Upload, X, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadToCloudinary } from '@/lib/cloudinary';
import { cleanLabel, MAX_LABEL_CHARS, MAX_LABEL_WORDS } from '@/lib/app-categories';

interface AppCategory {
  _id: string;
  label: string;
  image: string;
  categoryId?: string | null;
  category?: { _id: string; name: string } | null;
  order: number;
  active: boolean;
}

interface CategoryOption { _id: string; name: string; level: number }

/** Minimal shape of the tree the categories page already loads. */
interface CategoryNode { _id: string; name: string; children?: CategoryNode[] }

/** Flatten the category tree (parents then their subcategories) for the "Opens in the Shop" dropdown. */
function flatten(nodes: CategoryNode[], level = 0): CategoryOption[] {
  return nodes.flatMap((n) => [{ _id: n._id, name: n.name, level }, ...flatten(n.children ?? [], level + 1)]);
}

interface FormData {
  label: string;
  image: string;
  categoryId: string;   // '' = not linked (tile opens the Shop overview)
  order: number;
  active: boolean;
}

const EMPTY_FORM: FormData = { label: '', image: '', categoryId: '', order: 0, active: true };

/** Resolves with the image's pixel size so we can insist on a square. */
function readImageSize(file: File): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve({ w: img.naturalWidth, h: img.naturalHeight }); };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export default function AppCategoriesPanel({
  branchName,
  categories,
}: {
  branchName: string;
  /** The category tree already loaded by the categories page. */
  categories: CategoryNode[];
}) {
  const [items, setItems]         = useState<AppCategory[]>([]);
  const [loading, setLoading]     = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing]     = useState<AppCategory | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving]       = useState(false);
  const [form, setForm]           = useState<FormData>(EMPTY_FORM);

  const options = flatten(categories);

  useEffect(() => { fetchItems(); }, []);

  const fetchItems = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/app-categories?all=true');
      if (res.ok) setItems((await res.json()).appCategories || []);
      else toast.error('Failed to load app categories');
    } catch {
      toast.error('Failed to load app categories');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => { setForm(EMPTY_FORM); setEditing(null); };

  const openCreate = () => { resetForm(); setShowModal(true); };

  const openEdit = (c: AppCategory) => {
    setEditing(c);
    setForm({
      label: c.label,
      image: c.image,
      categoryId: c.categoryId ? String(c.categoryId) : '',
      order: c.order || 0,
      active: c.active,
    });
    setShowModal(true);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Please upload an image file'); return; }
    if (file.size > 5 * 1024 * 1024)     { toast.error('Image must be less than 5MB'); return; }

    const size = await readImageSize(file);
    if (!size) { toast.error('Could not read that image'); return; }
    // Allow 2px of slack for odd exports; anything else is not square.
    if (Math.abs(size.w - size.h) > 2) {
      toast.error(`Image must be square (e.g. 512×512). This one is ${size.w}×${size.h}.`);
      return;
    }

    try {
      setUploading(true);
      const url = await uploadToCloudinary(file);
      setForm((prev) => ({ ...prev, image: url }));
      toast.success('Uploaded successfully');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    const label = cleanLabel(form.label);
    if (!label) { toast.error(`Label must be 1-${MAX_LABEL_WORDS} words`); return; }
    if (!form.image) { toast.error('Please upload a square image'); return; }

    try {
      setSaving(true);
      const url    = editing ? `/api/app-categories/${editing._id}` : '/api/app-categories';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label,
          image: form.image,
          categoryId: form.categoryId || null,
          order: form.order,
          active: form.active,
        }),
      });
      if (res.ok) {
        toast.success(editing ? 'App category updated' : 'App category created');
        setShowModal(false);
        resetForm();
        fetchItems();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Failed to save app category');
      }
    } catch {
      toast.error('An error occurred');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: AppCategory) => {
    if (!confirm(`Delete "${c.label}" from the app?`)) return;
    try {
      const res = await fetch(`/api/app-categories/${c._id}`, { method: 'DELETE' });
      if (res.ok) { toast.success('Deleted'); fetchItems(); }
      else { const d = await res.json().catch(() => ({})); toast.error(d.error || 'Failed to delete'); }
    } catch { toast.error('An error occurred'); }
  };

  const words = wordCount(form.label);
  const labelTooLong = words > MAX_LABEL_WORDS || form.label.trim().length > MAX_LABEL_CHARS;

  return (
    <div>
      <div>
        <div className="flex justify-between items-center mb-6">
          <p className="text-gray-600">
            The scrollable category tiles at the top of the mobile app for {branchName}.
          </p>
          <button
            onClick={openCreate}
            className="flex items-center space-x-2 bg-brand-orange text-white px-6 py-3 rounded-lg hover:bg-orange-600 transition-colors"
          >
            <Plus className="w-5 h-5" /><span>Add Tile</span>
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-orange" />
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center">
            <Smartphone className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No app categories yet</h3>
            <p className="text-gray-600 mb-6">The app's category strip stays hidden until you add at least one tile.</p>
            <button onClick={openCreate} className="btn-primary">Add Tile</button>
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((c) => (
              <div key={c._id} className="flex items-center justify-between p-4 bg-white rounded-lg shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center space-x-4 flex-1 min-w-0">
                  <span className="w-8 text-center text-sm font-semibold text-gray-400">{c.order}</span>
                  <img src={c.image} alt={c.label} className="w-14 h-14 object-cover rounded-lg border border-gray-200 bg-gray-50" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-brand-black">{c.label}</h3>
                      {!c.active && <span className="text-xs px-2 py-1 bg-gray-200 text-gray-600 rounded">Hidden</span>}
                    </div>
                    <p className="text-sm text-gray-500 truncate">
                      {c.category ? <>Opens: {c.category.name}</> : <>Opens: Shop overview</>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  <button onClick={() => openEdit(c)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Edit">
                    <Edit2 className="w-5 h-5" />
                  </button>
                  <button onClick={() => handleDelete(c)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete">
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── Modal ── */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-2xl font-bold text-brand-black">{editing ? 'Edit Tile' : 'Add Tile'}</h2>
              </div>

              <div className="p-6 space-y-6">
                {/* Square image */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Image (square) *</label>
                  {form.image ? (
                    <div className="relative w-40 h-40">
                      <img src={form.image} alt="Tile" className="w-40 h-40 object-cover rounded-lg border border-gray-200 bg-gray-50" />
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, image: '' })}
                        className="absolute -top-2 -right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <input type="file" accept="image/*" id="upload-app-category" onChange={handleUpload} disabled={uploading} className="hidden" />
                      <label
                        htmlFor="upload-app-category"
                        className={`flex flex-col items-center justify-center w-40 h-40 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-brand-orange transition-colors ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <Upload className="w-8 h-8 text-gray-400 mb-2" />
                        <span className="text-sm text-gray-600">{uploading ? 'Uploading…' : 'Upload image'}</span>
                        <span className="text-xs text-gray-500 mt-1">Square, e.g. 512×512</span>
                      </label>
                    </>
                  )}
                  <p className="text-xs text-gray-500 mt-2">A transparent PNG looks best on the dark and white tiles.</p>
                </div>

                {/* Label */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Label *</label>
                  <input
                    type="text"
                    value={form.label}
                    onChange={(e) => setForm({ ...form, label: e.target.value })}
                    placeholder="e.g. Fresh Meat"
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:border-transparent ${labelTooLong ? 'border-red-400 focus:ring-red-400' : 'border-gray-300 focus:ring-brand-orange'}`}
                  />
                  <p className={`text-xs mt-1 ${labelTooLong ? 'text-red-600' : 'text-gray-500'}`}>
                    {words}/{MAX_LABEL_WORDS} words · {form.label.trim().length}/{MAX_LABEL_CHARS} characters
                  </p>
                </div>

                {/* Link */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Opens in the Shop</label>
                  <select
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent bg-white"
                  >
                    <option value="">Shop overview (all categories)</option>
                    {options.map((o) => (
                      <option key={o._id} value={o._id}>{`${'— '.repeat(o.level || 0)}${o.name}`}</option>
                    ))}
                  </select>
                </div>

                {/* Order + active */}
                <div className="flex items-end gap-6">
                  <div className="flex-1">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Order</label>
                    <input
                      type="number" value={form.order}
                      onChange={(e) => setForm({ ...form, order: parseInt(e.target.value) || 0 })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-orange focus:border-transparent"
                    />
                  </div>
                  <label className="flex items-center space-x-2 pb-2">
                    <input
                      type="checkbox" checked={form.active}
                      onChange={(e) => setForm({ ...form, active: e.target.checked })}
                      className="w-4 h-4 text-brand-orange focus:ring-brand-orange border-gray-300 rounded"
                    />
                    <span className="text-sm font-medium text-gray-700">Show in app</span>
                  </label>
                </div>

                <div className="flex space-x-3 pt-2">
                  <button
                    type="button"
                    onClick={() => { setShowModal(false); resetForm(); }}
                    className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button" onClick={handleSubmit}
                    disabled={saving || uploading || labelTooLong}
                    className="flex-1 px-6 py-3 bg-brand-orange text-white rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? 'Saving…' : editing ? 'Update' : 'Create'}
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