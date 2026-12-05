import {
  isKvConfigured,
  kvGetBooth,
  normalizeRoomCode,
  type VercelApiRequest,
  type VercelApiResponse,
} from '../_store';

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (!isKvConfigured()) {
    res.status(503).json({ error: 'KV_NOT_CONFIGURED' });
    return;
  }

  const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
  const id = normalizeRoomCode(rawId);

  try {
    const booth = await kvGetBooth(id);
    if (!booth) {
      res.status(404).json({ error: 'Không tìm thấy phòng chụp với mã này.' });
      return;
    }
    res.status(200).json({ booth });
  } catch {
    res.status(503).json({ error: 'KV_STORE_FAILED' });
  }
}
