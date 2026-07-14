import { auth, currentUser } from '@clerk/nextjs/server';
import pdfParse from 'pdf-parse';
import { checkRateLimit } from '@/lib/rate-limit';
import { getOrCreateUser } from '@/lib/supabase';

const MAX_BYTES = 5 * 1024 * 1024; // 5MB cap, TRD §6
const PDF_MAGIC = Buffer.from('%PDF-');

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return new Response('unauthorized', { status: 401 });

  // rate_limits.user_id is a foreign key to the internal users.id (uuid),
  // not Clerk's string id, so the internal user has to be resolved first.
  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
  const user = await getOrCreateUser(userId, email);

  // Separate from the daily review cap — this bounds PDF-parsing CPU/memory
  // abuse specifically, not the AI cost the daily cap is protecting.
  const allowed = await checkRateLimit(user.id, 'upload-resume', 20, 60);
  if (!allowed) {
    return Response.json(
      { error: 'rate_limited', message: 'Too many uploads — try again in a few minutes.' },
      { status: 429 }
    );
  }

  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return Response.json({ error: 'no_file' }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return Response.json({ error: 'file_too_large' }, { status: 413 });
  }

  const buf = Buffer.from(await file.arrayBuffer());

  // Never trust the extension or declared MIME type alone — sniff the magic bytes.
  const looksLikePdf =
    file.type === 'application/pdf' || buf.subarray(0, 5).equals(PDF_MAGIC);
  if (!looksLikePdf) {
    return Response.json({ error: 'invalid_file_type' }, { status: 400 });
  }

  let text = '';
  try {
    const parsed = await pdfParse(buf);
    text = parsed.text?.trim() ?? '';
  } catch (err) {
    console.error('[upload-resume] pdf parse failed', err);
    return Response.json(
      { error: 'unreadable_pdf', message: "We couldn't read text from this PDF — try a different file." },
      { status: 422 }
    );
  }

  // Scanned image-only PDFs parse "successfully" but yield empty/garbage text.
  if (text.length < 40) {
    return Response.json(
      { error: 'empty_text', message: "We couldn't read text from this PDF — try a different file." },
      { status: 422 }
    );
  }

  // Not persisted here — resume_text is only written once a review is run (§2 of APP_FLOW).
  return Response.json({ resume_text: text });
}
