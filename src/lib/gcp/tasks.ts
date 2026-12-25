import { CloudTasksClient } from '@google-cloud/tasks';

const globalForTasks = globalThis as unknown as { __careerLensTasks?: CloudTasksClient };

function getTasksClient(): CloudTasksClient {
  if (!globalForTasks.__careerLensTasks) {
    globalForTasks.__careerLensTasks = new CloudTasksClient();
  }
  return globalForTasks.__careerLensTasks;
}

export async function enqueueBackgroundJob(jobId: string): Promise<void> {
  const project = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
  const location = process.env.GCP_REGION || 'us-central1';
  const queue = process.env.CLOUD_TASKS_QUEUE || 'careerlens-jobs';
  const baseUrl = process.env.CLOUD_RUN_URL;
  const saEmail = process.env.TASK_INVOKER_SA_EMAIL;

  if (!project || !baseUrl || !saEmail) {
    throw new Error(
      'GCP_PROJECT_ID, CLOUD_RUN_URL, and TASK_INVOKER_SA_EMAIL must be configured for Cloud Tasks'
    );
  }

  const client = getTasksClient();
  const parent = client.queuePath(project, location, queue);

  await client.createTask({
    parent,
    task: {
      httpRequest: {
        httpMethod: 'POST',
        url: `${baseUrl.replace(/\/$/, '')}/api/internal/run-job`,
        headers: { 'Content-Type': 'application/json' },
        body: Buffer.from(JSON.stringify({ jobId })).toString('base64'),
        oidcToken: {
          serviceAccountEmail: saEmail,
          audience: baseUrl.replace(/\/$/, ''),
        },
      },
    },
  });
}
