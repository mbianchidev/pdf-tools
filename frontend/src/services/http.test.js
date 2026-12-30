import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError, requestBlob, requestJson } from './http';
import { getApiErrorMessage, jobService } from './jobService';
import { pdfService } from './pdfService';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

describe('HTTP services', () => {
  beforeEach(() => { vi.stubGlobal('fetch', vi.fn()); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('exposes the status and API message of a failed request', async () => {
    fetch.mockResolvedValue(json({ code: 'BAD_PASSWORD', message: 'Synthetic failure' }, 422));
    const error = await requestJson('/api/synthetic').catch((failure) => failure);
    expect(error).toBeInstanceOf(HttpError);
    expect(error.response).toEqual({ status: 422, data: { code: 'BAD_PASSWORD', message: 'Synthetic failure' } });
    expect(getApiErrorMessage(error, 'Fallback')).toBe('Synthetic failure');
  });

  it('reads the API message when a file download fails', async () => {
    fetch.mockResolvedValue(json({ message: 'File expired' }, 404));
    const error = await requestBlob('/api/synthetic').catch((failure) => failure);
    expect(getApiErrorMessage(error, 'Fallback')).toBe('File expired');
  });

  it('keeps a non-JSON error body as text', async () => {
    fetch.mockResolvedValue(new Response('<html>Too large</html>', { status: 413 }));
    await expect(requestJson('/api/synthetic')).rejects.toMatchObject({
      response: { status: 413, data: '<html>Too large</html>' },
    });
  });

  it('reports an unreachable server but passes a cancellation through', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(requestJson('/api/synthetic')).rejects.toThrow('Could not reach the server');
    const controller = new AbortController();
    controller.abort();
    const aborted = new DOMException('Aborted', 'AbortError');
    fetch.mockRejectedValue(aborted);
    await expect(requestJson('/api/synthetic', { signal: controller.signal })).rejects.toBe(aborted);
  });

  it('creates and cancels jobs', async () => {
    const { signal } = new AbortController();
    const file = new File(['synthetic'], 'synthetic.pdf');
    fetch.mockResolvedValueOnce(json({ id: 'job-1' })).mockResolvedValueOnce(json({ status: 'CANCELLED' }));
    await expect(jobService.create('merge', [file], { level: 1 }, signal)).resolves.toEqual({ id: 'job-1' });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/v1/jobs');
    expect(options).toMatchObject({ method: 'POST', signal });
    expect(options.headers).toBeUndefined();
    expect(options.body.get('options')).toBe('{"level":1}');
    expect(options.body.get('files').name).toBe('synthetic.pdf');
    await expect(jobService.cancel('job-1')).resolves.toEqual({ status: 'CANCELLED' });
    expect(fetch).toHaveBeenLastCalledWith('/api/v1/jobs/job-1', { method: 'DELETE' });
  });

  it('runs an operation and downloads its result', async () => {
    fetch.mockResolvedValueOnce(json({ success: true, outputFilename: 'result.pdf' }))
      .mockResolvedValueOnce(new Response('synthetic result'));
    const blob = await pdfService.extractPages(new File(['x'], 'source.pdf'), '1-2');
    expect(await blob.text()).toBe('synthetic result');
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/pdf/extract', '/api/pdf/download/result.pdf']);
    expect(fetch.mock.calls[0][1].body.get('originalFilename')).toBe('source.pdf');
  });
});
