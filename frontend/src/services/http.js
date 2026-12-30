const parseBody = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export class HttpError extends Error {
  constructor(status, data) {
    super(`Request failed with status ${status}`);
    this.name = 'HttpError';
    this.response = { status, data };
  }
}

const send = async (url, options) => {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    throw new Error('Could not reach the server. Check your connection and try again.', { cause: error });
  }
  if (!response.ok) {
    throw new HttpError(response.status, parseBody(await response.text()));
  }
  return response;
};

export const requestJson = async (url, options) => parseBody(await (await send(url, options)).text());

export const requestBlob = async (url, options) => (await send(url, options)).blob();
