// app/api/category-mosaic/route.ts
//
//   GET /api/category-mosaic?branchId=...   public -> { tiles: [{ key, image }] }  (always all three, image '' when unset)
//   GET /api/category-mosaic?all=true       admin  -> same, for your own branch
//   PUT /api/category-mosaic                admin  -> body { key, image }  (image '' resets that tile to the app's default photo)
//
// Same permissions as categories (categories:read / categories:write).

import { NextRequest, NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requirePermission } from '@/lib/with-permission';
import { MOSAIC_KEYS, isMosaicKey } from '@/lib/category-mosaic';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const sp       = request.nextUrl.searchParams;
    const all      = sp.get('all');
    const branchId = sp.get('branchId');

    let branchFilter: ObjectId;

    if (all === 'true') {
      const auth = await requirePermission('categories:read');
      if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
      if (!auth.branchId) return NextResponse.json({ error: 'Super admins must act within a branch' }, { status: 400 });
      branchFilter = new ObjectId(auth.branchId.toString());
    } else {
      if (!branchId || !ObjectId.isValid(branchId)) {
        return NextResponse.json({ error: 'branchId is required' }, { status: 400 });
      }
      branchFilter = new ObjectId(branchId);
    }

    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');
    const docs = await db.collection('categoryMosaic').find({ branchId: branchFilter }).toArray();
    const byKey = new Map(docs.map((d: any) => [d.key, d.image || '']));

    // Always return all three slots, in a stable order.
    return NextResponse.json({ tiles: MOSAIC_KEYS.map((key) => ({ key, image: byKey.get(key) || '' })) });
  } catch (error) {
    console.error('Failed to fetch category mosaic:', error);
    return NextResponse.json({ error: 'Failed to fetch category mosaic' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requirePermission('categories:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Super admins cannot edit the mosaic directly. Please assign to a branch.' }, { status: 403 });
  }

  try {
    const body = await request.json();

    if (!isMosaicKey(body.key)) {
      return NextResponse.json({ error: `key must be one of: ${MOSAIC_KEYS.join(', ')}` }, { status: 400 });
    }
    const image = typeof body.image === 'string' ? body.image.trim() : '';
    if (image && !/^https?:\/\//i.test(image)) {
      return NextResponse.json({ error: 'image must be an http(s) URL, or empty to reset' }, { status: 400 });
    }

    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    // branchId + key are the upsert filter, so they are written automatically on insert.
    await db.collection('categoryMosaic').updateOne(
      { branchId: auth.branchId, key: body.key },
      { $set: { image, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update category mosaic:', error);
    return NextResponse.json({ error: 'Failed to update category mosaic' }, { status: 500 });
  }
}