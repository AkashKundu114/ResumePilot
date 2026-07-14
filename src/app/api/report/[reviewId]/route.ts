import { auth, currentUser } from '@clerk/nextjs/server';
import { getOrCreateUser, supabaseAdmin } from '@/lib/supabase';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { toPdfSafeText } from '@/lib/pdf-text';

export async function GET(req: Request, { params }: { params: Promise<{ reviewId: string }> }) {
  const { userId } = await auth();
  if (!userId) return new Response('unauthorized', { status: 401 });

  const { reviewId } = await params;
  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? '';
  const user = await getOrCreateUser(userId, email);

  if (user.plan !== 'pro') {
    return Response.json({ error: 'pro_required' }, { status: 403 });
  }

  const { data: review, error } = await supabaseAdmin
    .from('reviews')
    .select('id, user_id, match_score, ats_score, feedback, created_at')
    .eq('id', reviewId)
    .single();

  if (error || !review) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }

  // Plan check alone isn't enough — without this, any Pro user could pull
  // another user's report by guessing/enumerating review IDs. Not called
  // out explicitly in TRD §8, but required.
  if (review.user_id !== user.id) {
    return Response.json({ error: 'not_found' }, { status: 404 }); // 404, not 403 — avoid confirming existence
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 800;
  const draw = (text: string, opts: { size?: number; f?: typeof font } = {}) => {
    const f = opts.f ?? font;
    page.drawText(toPdfSafeText(f, text), { x: 50, y, size: opts.size ?? 11, font: f, color: rgb(0.1, 0.1, 0.1) });
    y -= (opts.size ?? 11) + 8;
  };

  let bytes: Uint8Array;
  try {
    draw('ResumePilot — Review Report', { size: 18, f: bold });
    draw(new Date(review.created_at).toLocaleDateString(), { size: 10 });
    y -= 10;
    draw(`Match Score: ${review.match_score}%`, { size: 14, f: bold });
    draw(`ATS Compatibility Score: ${review.ats_score}%`, { size: 14, f: bold });
    y -= 10;

    const feedback = review.feedback as { strengths: string[]; missing_skills: string[]; improvements: string[] };
    const section = (title: string, items: string[]) => {
      draw(title, { size: 12, f: bold });
      for (const item of items) draw(`• ${item}`);
      y -= 6;
    };
    section('Strengths', feedback.strengths ?? []);
    section('Missing Skills', feedback.missing_skills ?? []);
    section('Suggested Improvements', feedback.improvements ?? []);

    bytes = await pdfDoc.save();
  } catch (err) {
    // toPdfSafeText should make this unreachable in the normal case, but a
    // font/layout failure here shouldn't surface as an unhandled 500 with a
    // stack trace — this is a user-facing download, not an internal call.
    console.error('[report] pdf generation failed', err);
    return Response.json(
      { error: 'report_generation_failed', message: "We couldn't generate this report. Please try again." },
      { status: 500 }
    );
  }

  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="resumepilot-report-${reviewId}.pdf"`,
    },
  });
}