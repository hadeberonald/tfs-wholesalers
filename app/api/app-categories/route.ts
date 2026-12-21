// app/api/app-categories/route.ts
//
// "App categories" = the tiles in the mobile app's home-screen strip.
// Each one is just: a square image, a 1-2 word label, and (optionally) the real
// category it opens in the Shop. Plus order/active so they can be arranged and hidden.
//
//   GET  /api/app-categories?branchId=...        public  -> active tiles for the app
//   GET  /api/app-categories?all=true            admin   -> every tile for your branch (incl. inactive)
//   POST /api/app-categories                     admin   -> create
//
// Uses the same permissions as categories (categories:read / categories:write), so there is
// nothing new to configure in roles.

import { NextRequest, NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requirePermission } from '@/lib/with-permission';
import { cleanLabel, LABEL_ERROR } from '@/lib/app-categories';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const sp       = request.nextUrl.searchParams;
    const all      = sp.get('all');
    const branchId = sp.get('branchId');

    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    const query: any = {};

    if (all === 'true') {
      const auth = await requirePermission('categories:read');
      if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
      if (!auth.isSuperAdmin && auth.branchId) query.branchId = auth.branchId;
    } else {
      if (!branchId || !ObjectId.isValid(branchId)) {
        return NextResponse.json({ error: 'branchId is required' }, { status: 400 });
      }
      query.branchId = new ObjectId(branchId);
      query.active = true;
    }

    const appCategories = await db.collection('appCategories')
      .find(query).sort({ order: 1, createdAt: 1 }).toArray();

    // Inline the linked category's name/slug so the app can open it without a second request.
    const linkIds = appCategories
      .map((c: any) => c.categoryId)
      .filter((id: any) => id && ObjectId.isValid(id.toString()))
      .map((id: any) => new ObjectId(id.toString()));

    const linked = linkIds.length
      ? await db.collection('categories')
          .find({ _id: { $in: linkIds } }, { projection: { name: 1, slug: 1, active: 1 } })
          .toArray()
      : [];
    const byId = new Map(linked.map((c: any) => [c._id.toString(), c]));

    const result = appCategories
      .map((c: any) => {
        const cat = c.categoryId ? byId.get(c.categoryId.toString()) : null;
        return { ...c, category: cat ? { _id: cat._id, name: cat.name, slug: cat.slug, active: cat.active } : null };
      })
      // For the public app, hide tiles whose linked category has since been disabled/deleted.
      .filter((c: any) => all === 'true' || !c.categoryId || (c.category && c.category.active !== false));

    return NextResponse.json({ appCategories: result });
  } catch (error) {
    console.error('Failed to fetch app categories:', error);
    return NextResponse.json({ error: 'Failed to fetch app categories' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requirePermission('categories:write');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (auth.isSuperAdmin) {
    return NextResponse.json({ error: 'Super admins cannot create app categories directly. Please assign to a branch.' }, { status: 403 });
  }

  try {
    const body = await request.json();

    const label = cleanLabel(body.label);
    if (!label) return NextResponse.json({ error: LABEL_ERROR }, { status: 400 });

    const image = typeof body.image === 'string' ? body.image.trim() : '';
    if (!/^https?:\/\//i.test(image)) {
      return NextResponse.json({ error: 'A square image is required' }, { status: 400 });
    }

    const client = await clientPromise;
    const db = client.db('tfs-wholesalers');

    let categoryId: ObjectId | null = null;
    if (body.categoryId) {
      if (!ObjectId.isValid(body.categoryId)) return NextResponse.json({ error: 'Invalid linked category' }, { status: 400 });
      const cat = await db.collection('categories').findOne({ _id: new ObjectId(body.categoryId), branchId: auth.branchId });
      if (!cat) return NextResponse.json({ error: 'Linked category not found in your branch' }, { status: 400 });
      categoryId = cat._id;
    }

    const doc = {
      label,
      image,
      categoryId,
      order:  Number.isFinite(Number(body.order)) ? Number(body.order) : 0,
      active: body.active !== undefined ? Boolean(body.active) : true,
      branchId: auth.branchId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await db.collection('appCategories').insertOne(doc);
    return NextResponse.json({ id: result.insertedId }, { status: 201 });
  } catch (error) {
    console.error('Failed to create app category:', error);
    return NextResponse.json({ error: 'Failed to create app category' }, { status: 500 });
  }
}