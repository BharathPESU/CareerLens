'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

export interface JobProgress {
  percent: number;
  message: string;
}

export interface BackgroundJob {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled' | string;
  progress?: JobProgress;
  result?: unknown;
  error?: string | null;
  createdAt?: string | number;
}

interface UseBackgroundJobOptions {
  userId?: string;
  authToken?: string;
  onProgress?: (jobId: string, progress: JobProgress) => void;
  onComplete?: (jobId: string, result: unknown) => void;
  onError?: (jobId: string, error: string) => void;
}

const POLL_INTERVAL = 5000;

/**
 * Pure-GCP background job hook using Server-Sent Events (GET /api/jobs/[jobId]/stream)
 * with automatic HTTP polling fallback. Zero Socket.IO, zero Redis, zero Firebase client SDK.
 */
export function useBackgroundJobs(options: UseBackgroundJobOptions = {}) {
  const { onProgress, onComplete, onError } = options;

  const [jobs, setJobs] = useState<Map<string, BackgroundJob>>(new Map());
  const [connected, setConnected] = useState(false);
  const sourcesRef = useRef<Map<string, EventSource>>(new Map());
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const upsertJob = useCallback(
    (raw: Record<string, unknown>) => {
      const jobId = String(raw.id || raw.jobId || '');
      if (!jobId) return;

      const next: BackgroundJob = {
        jobId,
        status: String(raw.status || 'queued'),
        progress: raw.progress as JobProgress | undefined,
        result: raw.result,
        error: typeof raw.error === 'string' ? raw.error : null,
        createdAt: (raw.createdAt as string | number) || Date.now(),
      };

      setJobs((prev) => {
        const copy = new Map(prev);
        copy.set(jobId, next);
        return copy;
      });

      if (next.status === 'processing' && next.progress) {
        onProgress?.(jobId, next.progress);
      } else if (next.status === 'completed') {
        onComplete?.(jobId, next.result);
      } else if (next.status === 'failed' && next.error) {
        onError?.(jobId, next.error);
      }
    },
    [onProgress, onComplete, onError]
  );

  const subscribeToJob = useCallback(
    (jobId: string) => {
      if (typeof window === 'undefined' || sourcesRef.current.has(jobId)) return;

      const es = new EventSource(`/api/jobs/${encodeURIComponent(jobId)}/stream`);
      sourcesRef.current.set(jobId, es);

      es.onopen = () => setConnected(true);
      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          upsertJob(data);
          if (
            data.status === 'completed' ||
            data.status === 'failed' ||
            data.status === 'cancelled'
          ) {
            es.close();
            sourcesRef.current.delete(jobId);
          }
        } catch {
          // ignore malformed event
        }
      };
      es.onerror = () => {
        setConnected(false);
        es.close();
        sourcesRef.current.delete(jobId);
      };
    },
    [upsertJob]
  );

  const createJob = useCallback(
    async (payload: Record<string, unknown>): Promise<string | null> => {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create background job');
      }
      const data = await res.json();
      if (data.jobId) {
        upsertJob({ id: data.jobId, status: data.status || 'queued' });
        subscribeToJob(data.jobId);
        return data.jobId;
      }
      return null;
    },
    [subscribeToJob, upsertJob]
  );

  const cancelJob = useCallback(
    async (jobId: string) => {
      const es = sourcesRef.current.get(jobId);
      if (es) {
        es.close();
        sourcesRef.current.delete(jobId);
      }
      await fetch(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, {
        method: 'POST',
      });
      upsertJob({ id: jobId, status: 'cancelled' });
    },
    [upsertJob]
  );

  useEffect(() => {
    const activeSources = sourcesRef.current;
    // Polling fallback if SSE drops or is unavailable
    pollRef.current = setInterval(async () => {
      const activeIds = Array.from(jobs.values())
        .filter((j) => j.status === 'queued' || j.status === 'processing')
        .map((j) => j.jobId);
      for (const jobId of activeIds) {
        if (!activeSources.has(jobId)) {
          try {
            const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/status`, {
              cache: 'no-store',
            });
            if (res.ok) upsertJob(await res.json());
          } catch {
            // ignore transient polling failure
          }
        }
      }
    }, POLL_INTERVAL);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      activeSources.forEach((es) => es.close());
      activeSources.clear();
    };
  }, [jobs, upsertJob]);

  return {
    jobs: Array.from(jobs.values()),
    connected,
    createJob,
    cancelJob,
    subscribeToJob,
  };
}
