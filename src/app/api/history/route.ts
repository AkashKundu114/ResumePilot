import { auth, currentUser } from '@clerk/nextjs/server';
import { getOrCreateUser, supabaseAdmin } from '@/lib/supabase';

const PAGE_SIZE = 20;

export async function GET(req: Request) {
  const { userId } = await auth();
  if (!userId) return new Response('unauthorized', { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
  const user = await getOrCreateUser(userId, email);

  const { searchParams } = new URL(req.url);
  const pageParam = Number(searchParams.get('page') ?? '0');
  const page = Number.isInteger(pageParam) && pageParam >= 0 ? pageParam : 0;

  const { count } = await supabaseAdmin
    .from('reviews')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);

  if (user.plan !== 'pro') {
    return Response.json({ locked: true, count: count ?? 0, reviews: [] });
  }

  const from = page * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data: reviews, error } = await supabaseAdmin
    .from('reviews')
    .select('id, match_score, ats_score, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    console.error('[history] failed to load reviews', error);
    return Response.json({ error: 'server_error' }, { status: 500 });
  }

  return Response.json({
    locked: false,
    count: count ?? 0,
    page,
    page_size: PAGE_SIZE,
    reviews: reviews ?? [],
  });
}
