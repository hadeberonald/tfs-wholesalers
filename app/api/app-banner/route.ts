// app/api/app-banner/route.ts
//
// The big clickable banner under "Top picks" on the mobile app's home screen (it opens the Specials page).
// One image per branch. Titles/links are not editable - only the picture.
//
//   GET /api/app-banner?branchId=...   public -> { image }   ('' = app shows its built-in default banner)
//   GET /api/app-banner?all=true       admin  -> { image }   (your own branch)
//   PUT /api/app-banner                admin  -> body { image }  ('' resets to the app default)
//
// Same permissions as the hero banners / categories area (categories:read / categories:write).

import { NextRequest, NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requirePermission } from '@/lib/with-permission';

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
    const doc = await db.collection('appBanner').findOne({ branchId: branchFilter });

    return NextResponse.json({ image: doc?.image || '' });
  } catch (error) {
    console.error('Failed to fetch app banner:', error);
    return NextResponse.json({ error: 'Failed to fetch app banner' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requirePermission('categories:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Super admins cannot edit the app banner directly. Please assign to a branch.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const image = typeof body.image === 'string' ? body.image.trim() : '';
    if (image && !/^https?:\/\//i.test(image)) {
      return NextResponse.json({ error: 'image must be an http(s) URL, or empty to reset' }, { status: 400 });
    }

    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    await db.collection('appBanner').updateOne(
      { branchId: auth.branchId },
      { $set: { image, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update app banner:', error);
    return NextResponse.json({ error: 'Failed to update app banner' }, { status: 500 });
  }
}