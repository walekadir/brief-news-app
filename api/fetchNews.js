const STANDARD_CATEGORIES = new Set([
  'business',
  'entertainment',
  'general',
  'health',
  'science',
  'sports',
  'technology'
]);

function buildNewsUrl(category, apiKey) {
  if (STANDARD_CATEGORIES.has(category)) {
    return `https://newsapi.org/v2/top-headlines?country=ng&category=${category}&pageSize=10&apiKey=${apiKey}`;
  }

  const query = encodeURIComponent(`${category} AND Nigeria`);
  return `https://newsapi.org/v2/everything?q=${query}&sortBy=publishedAt&pageSize=10&apiKey=${apiKey}`;
}

function fallbackSummary(article) {
  return article.description || 'Summary unavailable for this story.';
}

export default async function handler(req, res) {
  const category = String(req.query.category || 'general').toLowerCase();
  const newsApiKey = process.env.NEWSAPI_KEY;
  const geminiApiKey = process.env.GEMINI_API_KEY;

  if (!newsApiKey) {
    return res.status(500).json({ error: 'NEWSAPI_KEY is not configured.' });
  }

  const newsUrl = buildNewsUrl(category, newsApiKey);

  try {
    const newsResponse = await fetch(newsUrl);
    const newsData = await newsResponse.json();

    if (!newsResponse.ok || newsData.status !== 'ok') {
      return res.status(500).json({
        error: newsData.message || 'Failed to fetch from NewsAPI.'
      });
    }

    const articles = (newsData.articles || []).filter(
      (article) => article?.title && article?.description && article.title !== '[Removed]'
    );

    const summarizedArticles = await Promise.all(
      articles.map(async (article) => {
        if (!geminiApiKey) {
          return {
            title: article.title,
            source: article.source?.name || 'Unknown source',
            publishedAt: article.publishedAt,
            url: article.url,
            summary: fallbackSummary(article)
          };
        }

        const prompt = `You are a smart journalist friend. Read this news headline and description, then write a 2-3 sentence summary in plain, casual English. No robotic intros. Just the facts simply.\n\nHeadline: ${article.title}\nDescription: ${article.description}`;

        try {
          const aiResponse = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.3 }
              })
            }
          );

          const aiData = await aiResponse.json();
          const summary = aiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

          return {
            title: article.title,
            source: article.source?.name || 'Unknown source',
            publishedAt: article.publishedAt,
            url: article.url,
            summary: summary || fallbackSummary(article)
          };
        } catch {
          return {
            title: article.title,
            source: article.source?.name || 'Unknown source',
            publishedAt: article.publishedAt,
            url: article.url,
            summary: fallbackSummary(article)
          };
        }
      })
    );

    return res.status(200).json({ articles: summarizedArticles });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Unexpected server error.' });
  }
}
