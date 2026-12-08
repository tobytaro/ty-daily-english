import {
  DriveConfigError,
  DriveNotFoundError,
  DriveUpstreamError,
  downloadDriveJson,
  resolveIndexJsonFile,
} from './_lib/drive.js';
import {
  NO_STORE_CACHE_CONTROL,
  jsonCacheControlFor,
  sendJson,
  sendMethodNotAllowed,
  wantsFreshRead,
  type ApiRequest,
  type ApiResponse,
} from './_lib/http.js';

export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendMethodNotAllowed(res, ['GET', 'HEAD']);
    return;
  }

  const fresh = wantsFreshRead(req.url);

  try {
    const data = await downloadDriveJson<unknown>(
      (bypassCache) => resolveIndexJsonFile(fresh || bypassCache),
      'Reading index (index.json) was not found in Google Drive.',
    );

    sendJson(res, 200, data, jsonCacheControlFor(fresh), req.method === 'HEAD');
  } catch (err) {
    if (err instanceof DriveNotFoundError) {
      sendJson(res, 404, { error: err.message }, NO_STORE_CACHE_CONTROL);
      return;
    }
    if (err instanceof DriveConfigError) {
      sendJson(res, 500, { error: err.message }, NO_STORE_CACHE_CONTROL);
      return;
    }
    if (err instanceof DriveUpstreamError) {
      sendJson(
        res,
        502,
        { error: 'Unable to read index from Google Drive.' },
        NO_STORE_CACHE_CONTROL,
      );
      return;
    }
    sendJson(
      res,
      500,
      { error: 'Unexpected error loading reading index.' },
      NO_STORE_CACHE_CONTROL,
    );
  }
}
