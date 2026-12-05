import {
  isKvConfigured,
  isSupabaseConfigured,
  kvDeleteBooth,
  kvGetBooth,
  normalizeRoomCode,
  supabaseDeleteBooth,
  supabaseGetBooth,
  type VercelApiRequest,
  type VercelApiResponse,
} from '../_store';

export default async function handler(req: VercelApiRequest, res: VercelApiResponse) {
  const useSupabase = isSupabaseConfigured();
  const useKv = isKvConfigured();

  if (!useSupabase && !useKv) {
    res.status(503).json({
      error:
        'Chưa cấu hình Supabase trên Vercel. Vui lòng thêm SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY vào Environment Variables.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
  const id = normalizeRoomCode(rawId);

  if (req.method === 'GET') {
    if (useSupabase) {
      try {
        const { booth, expired } = await supabaseGetBooth(id);
        if (expired) {
          res.status(410).json({ error: 'Phòng chụp này đã hết hạn lưu trữ và đã được xóa.' });
          return;
        }
        if (!booth) {
          res.status(404).json({ error: 'Không tìm thấy phòng chụp với mã này.' });
          return;
        }
        res.status(200).json({ booth });
        return;
      } catch (err) {
        console.error('Supabase get booth error:', err);
        res.status(500).json({ error: 'Không thể tải dữ liệu phòng từ Supabase.' });
        return;
      }
    }

    try {
      const booth = await kvGetBooth(id);
      if (!booth) {
        res.status(404).json({ error: 'Không tìm thấy phòng chụp hoặc mã phòng đã hết hạn.' });
        return;
      }
      res.status(200).json({ booth });
      return;
    } catch {
      res.status(503).json({ error: 'Không thể tải dữ liệu phòng.' });
      return;
    }
  }

  if (req.method === 'DELETE') {
    if (useSupabase) {
      try {
        const deleted = await supabaseDeleteBooth(id);
        if (!deleted) {
          res.status(404).json({ error: 'Không tìm thấy phòng để xóa.' });
          return;
        }
        res.status(200).json({ deleted: true });
        return;
      } catch (err) {
        console.error('Supabase delete booth error:', err);
        res.status(500).json({ error: 'Không thể xóa ảnh và phòng chụp.' });
        return;
      }
    }

    try {
      const deleted = await kvDeleteBooth(id);
      if (!deleted) {
        res.status(404).json({ error: 'Không tìm thấy phòng để xóa.' });
        return;
      }
      res.status(200).json({ deleted: true });
      return;
    } catch {
      res.status(503).json({ error: 'Không thể xóa phòng.' });
      return;
    }
  }

  res.status(405).json({ error: 'Method not allowed' });
}
