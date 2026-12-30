import { requestBlob, requestJson } from './http';

export const normalizeJobApiBaseUrl = (baseUrl) => baseUrl.replace(/\/+$/, '');

const JOB_API_BASE_URL = normalizeJobApiBaseUrl(
  import.meta.env.VITE_JOB_API_URL || '/api/v1',
);

const resolveApiUrl = (path) => {
  const configuredBase = new URL(JOB_API_BASE_URL, window.location.origin);
  return new URL(path, configuredBase.origin).toString();
};

export const jobService = {
  create: async (operation, files, options = {}, signal) => {
    const formData = new FormData();
    formData.append('operation', operation);
    formData.append('options', JSON.stringify(options));
    files.forEach((file) => formData.append('files', file));
    return requestJson(`${JOB_API_BASE_URL}/jobs`, { method: 'POST', body: formData, signal });
  },

  get: (jobId) => requestJson(`${JOB_API_BASE_URL}/jobs/${jobId}`),

  cancel: (jobId) => requestJson(`${JOB_API_BASE_URL}/jobs/${jobId}`, { method: 'DELETE' }),

  subscribe: (jobId, onJob, onError) => {
    const source = new EventSource(resolveApiUrl(`${JOB_API_BASE_URL}/jobs/${jobId}/events`));
    source.addEventListener('job', (event) => {
      onJob(JSON.parse(event.data));
    });
    source.onerror = (event) => {
      onError?.(event);
    };
    return () => source.close();
  },

  download: (output) => requestBlob(resolveApiUrl(output.downloadUrl)),

  getDownloadUrl: (output) => resolveApiUrl(output.downloadUrl),
};

export const getApiErrorMessage = (error, fallback) => (
  error.response?.data?.message || error.message || fallback
);
