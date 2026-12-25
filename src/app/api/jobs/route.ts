import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getFirestore, COLLECTIONS } from '@/lib/gcp/firestore';
import { getSessionUser } from '@/lib/gcp/auth-server';
import { enqueueBackgroundJob } from '@/lib/gcp/tasks';
import { verifySameOriginCsrf } from '@/lib/gcp/oidc';
import { logger } from '@/lib/gcp/logger';

const CreateJobSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('resume-optimization'),
    resumeText: z.string().min(10).max(50000),
    targetRole: z.string().min(2).max(120),
    industry: z.string().max(120).optional(),
  }),
  z.object({
    type: z.literal('skill-gap-analysis'),
    targetRole: z.string().min(2).max(120),
    industry: z.string().min(2).max(120),
    currentSkills: z.array(z.string().max(80)).min(1).max(100),
  }),
  z.object({
    type: z.literal('career-insights'),
    domain: z.string().min(2).max(120),
    currentRole: z.string().max(120).optional(),
    experienceLevel: z.enum(['Entry', 'Mid', 'Senior', 'Lead']).optional(),
    location: z.string().max(120).optional(),
  }),
]);

export async function POST(request: NextRequest) {
  if (!verifySameOriginCsrf(request)) {
    return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  }

  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const payload = CreateJobSchema.parse(await request.json());
    const jobId = `job_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    await getFirestore().collection(COLLECTIONS.JOBS).doc(jobId).set({
      id: jobId,
      userId: user.uid,
      type: payload.type,
      payload,
      status: 'queued',
      progress: { percent: 0, message: 'Queued for background processing' },
      result: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    });

    await enqueueBackgroundJob(jobId);

    logger.info('Background job created', { jobId, userId: user.uid, type: payload.type });

    return NextResponse.json({
      success: true,
      jobId,
      status: 'queued',
      message: 'Job queued successfully',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message || 'Invalid job payload' },
        { status: 400 }
      );
    }
    logger.error('Failed to create background job', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Failed to create job' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const snap = await getFirestore()
      .collection(COLLECTIONS.JOBS)
      .where('userId', '==', user.uid)
      .limit(50)
      .get();

    const jobs = snap.docs.map((d) => d.data());
    return NextResponse.json({ success: true, jobs, count: jobs.length });
  } catch (error) {
    logger.error('Failed to fetch user jobs', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ success: false, error: 'Failed to fetch jobs' }, { status: 500 });
  }
}
