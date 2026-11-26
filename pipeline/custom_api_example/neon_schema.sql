-- Neon DB (PostgreSQL) Schema for AutoNews Publishing
-- Execute this script in your Neon Console (SQL Editor)

CREATE TABLE IF NOT EXISTS news_articles (
    id SERIAL PRIMARY KEY,
    title VARCHAR(500) NOT NULL,
    slug VARCHAR(500) UNIQUE NOT NULL,
    summary TEXT,
    content_html TEXT NOT NULL,
    category VARCHAR(100) DEFAULT 'সাধারণ',
    tags TEXT[] DEFAULT '{}',
    featured_image_url TEXT,
    source_url TEXT,
    views_count INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'published',
    published_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_news_category ON news_articles(category);
CREATE INDEX IF NOT EXISTS idx_news_published_at ON news_articles(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_slug ON news_articles(slug);
