import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const { Pool } = pg;

let pool;
function getPool() {
  if (!pool) {
    const connectionString = process.env['DATABASE_URL'];
    if (!connectionString) {
      throw new Error('Missing DATABASE_URL in .env');
    }
    pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 5,
    });
  }
  return pool;
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

async function parseJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  let db;
  try {
    db = getPool();
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }

  try {
    if (req.method === 'GET') {
      const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const id = urlObj.searchParams.get('id');

      if (id) {
        const { rows } = await db.query(
          `SELECT id, title, author, preview_url, media_type, ascii_text, is_colored, settings, likes, downloads, created_at
           FROM public.gallery_posts
           WHERE id = $1`,
          [id]
        );
        if (!rows.length) return sendJson(res, 404, { error: 'Post not found' });
        return sendJson(res, 200, { post: rows[0] });
      }

      const sort = urlObj.searchParams.get('sort') || 'latest';
      const q = (urlObj.searchParams.get('q') || '').trim();
      const limit = Math.min(48, Math.max(1, parseInt(urlObj.searchParams.get('limit') || '24', 10)));
      const offset = Math.max(0, parseInt(urlObj.searchParams.get('offset') || '0', 10));

      const orderBy =
        sort === 'likes'
          ? 'likes DESC, created_at DESC'
          : sort === 'downloads'
            ? 'downloads DESC, created_at DESC'
            : 'created_at DESC';

      const params = [];
      let whereClause = '';
      if (q) {
        params.push(`%${q}%`);
        whereClause = 'WHERE title ILIKE $1 OR author ILIKE $1';
      }

      const limitIdx = params.length + 1;
      const offsetIdx = params.length + 2;
      params.push(limit, offset);

      const { rows } = await db.query(
        `SELECT id, title, author, preview_url, media_type, is_colored, settings, likes, downloads, created_at,
                (ascii_text IS NOT NULL AND length(ascii_text) > 0) AS has_ascii
         FROM public.gallery_posts
         ${whereClause}
         ORDER BY ${orderBy}
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        params
      );

      return sendJson(res, 200, { posts: rows });
    }

    if (req.method === 'POST') {
      const body = await parseJsonBody(req);
      const title = String(body.title || '').trim().slice(0, 80);
      const author = String(body.author || 'Anonymous').trim().slice(0, 40) || 'Anonymous';
      const previewUrl = String(body.preview_url || '').trim();
      const mediaType = ['image', 'video', 'gif'].includes(body.media_type) ? body.media_type : 'image';
      const asciiText = typeof body.ascii_text === 'string' ? body.ascii_text.slice(0, 2_000_000) : null;
      const isColored = Boolean(body.is_colored);
      const settings = body.settings && typeof body.settings === 'object' ? body.settings : {};

      if (!title) return sendJson(res, 400, { error: 'Title is required' });
      if (!previewUrl) return sendJson(res, 400, { error: 'Preview URL is required' });

      const { rows } = await db.query(
        `INSERT INTO public.gallery_posts (title, author, preview_url, media_type, ascii_text, is_colored, settings)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING id, title, author, preview_url, media_type, is_colored, settings, likes, downloads, created_at,
                   (ascii_text IS NOT NULL AND length(ascii_text) > 0) AS has_ascii`,
        [title, author, previewUrl, mediaType, asciiText, isColored, JSON.stringify(settings)]
      );

      return sendJson(res, 201, { post: rows[0] });
    }

    if (req.method === 'PATCH') {
      const body = await parseJsonBody(req);
      const { id, action } = body;
      if (!id) return sendJson(res, 400, { error: 'Post id is required' });

      if (action === 'like') {
        const { rows } = await db.query('SELECT public.increment_gallery_likes($1) AS count', [id]);
        return sendJson(res, 200, { id, likes: rows[0]?.count ?? 0 });
      }
      if (action === 'download') {
        const { rows } = await db.query('SELECT public.increment_gallery_downloads($1) AS count', [id]);
        return sendJson(res, 200, { id, downloads: rows[0]?.count ?? 0 });
      }
      return sendJson(res, 400, { error: 'Invalid action' });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('[Gallery API] Error:', err);
    return sendJson(res, 500, { error: err.message || 'Database error' });
  }
}
