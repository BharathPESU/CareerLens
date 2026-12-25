import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import { verifyInternalOidc } from '@/lib/gcp/oidc';
import { logger } from '@/lib/gcp/logger';
import { optimizeResumeWithAI } from '@/ai/flows/optimize-resume-ai';
import { analyzeSkillGapWithAI } from '@/ai/flows/analyze-skill-gap-ai';
import { analyzeCareerInsightsWithAI } from '@/ai/flows/analyze-career-insights-ai';

const RunJobSchema = z.object({
  jobId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const authorized = await verifyInternalOidc(req);
  if (!authorized) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let jobId = '';
  try {
    ({ jobId } = RunJobSchema.parse(await req.json()));
    const ref = getFirestore().collection(COLLECTIONS.JOBS).doc(jobId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const job = snap.data()!;
    if (job.status === 'cancelled' || job.status === 'completed') {
      return NextResponse.json({ ok: true, skipped: job.status });
    }

    await ref.set(
      {
        status: 'processing',
        progress: { percent: 25, message: 'Analyzing with Gemini...' },
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    const payload = job.payload || {};
    let result: unknown;

    switch (job.type) {
      case 'resume-optimization':
        result = await optimizeResumeWithAI(
          payload.resumeText,
          payload.targetRole,
          payload.industry || 'Technology'
        );
        break;
      case 'skill-gap-analysis':
        result = await analyzeSkillGapWithAI(
          payload.targetRole,
          payload.industry || 'Technology',
          payload.currentSkills || []
        );
        break;
      case 'career-insights':
        result = await analyzeCareerInsightsWithAI(payload.domain);
        break;
      default:
        throw new Error(`Unsupported job type: ${job.type}`);
    }

    await ref.set(
      {
        status: 'completed',
        progress: { percent: 100, message: 'Completed' },
        result,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    logger.info('Background job completed', { jobId, type: job.type });
    return NextResponse.json({ ok: true, jobId });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('Background job failed', { jobId, error: message });
    if (jobId) {
      await getFirestore()
        .collection(COLLECTIONS.JOBS)
        .doc(jobId)
        .set(
          {
            status: 'failed',
            progress: { percent: 100, message: 'Failed' },
            error: message,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
