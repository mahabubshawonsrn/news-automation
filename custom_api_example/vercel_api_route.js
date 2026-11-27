// Vercel Serverless Function: /api/news.js
// Stores automated AI news into your Neon DB (PostgreSQL)

import { neon } from '@neondatabase/serverless';

export default async function handler(req, res) {
  // Only accept POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  // Verify Bearer token if configured
  const authHeader = req.headers['authorization'];
  const expectedSecret = process.env.PIPELINE_SECRET;
  if (expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
    return res.status(401).json({ error: 'Unauthorized secret token' });
  }

  const {
    title,
    content,
    summary,
    category,
    tags,
    featured_image,
    source_url,
    published_at
  } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Missing required title or content' });
  }

  try {
    // Connect to Neon using serverless connection string from environment
    const sql = neon(process.env.DATABASE_URL);

    // Create URL slug
    const cleanSlug = title
      .toLowerCase()
      .replace(/[^\w\s\u0980-\u09FF]/gi, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 100) + '-' + Date.now().toString().slice(-4);

    const result = await sql`
      INSERT INTO news_articles (
        title, slug, summary, content_html, category, tags, featured_image_url, source_url, published_at
      ) VALUES (
        ${title},
        ${cleanSlug},
        ${summary || ''},
        ${content},
        ${category || 'জাতীয়'},
        ${tags || []},
        ${featured_image || ''},
        ${source_url || ''},
        ${published_at || new Date().toISOString()}
      )
      RETURNING id, slug, published_at;
    `;

    const row = result[0];
    return res.status(201).json({
      success: true,
      id: row.id,
      slug: row.slug,
      url: `https://${req.headers.host}/news/${row.slug}`,
      message: 'Article stored in Neon DB successfully!',
    });
  } catch (error) {
    console.error('Neon DB Insert Error:', error);
    return res.status(500).json({ error: error.message });
  }
}
