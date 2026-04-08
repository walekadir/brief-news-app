const FEEDS = [
    { source: 'Punch', url: 'https://punchng.com/feed/', priority: 6 },
    { source: 'Vanguard', url: 'https://www.vanguardngr.com/feed/', priority: 5 },
    { source: 'TechCabal', url: 'https://techcabal.com/feed/', priority: 4 },
    { source: 'Premium Times', url: 'https://www.premiumtimesng.com/feed/', priority: 3 },
    { source: 'Channels TV', url: 'https://www.channelstv.com/feed/', priority: 2 },
    { source: 'Daily Post', url: 'https://dailypost.ng/feed/', priority: 1 }
];

const CATEGORY_RULES = {
    politics: [
        'tinubu', 'senate', 'house of reps', 'representatives', 'governor', 'president',
        'minister', 'apc', 'pdp', 'lp', 'nnpp', 'inec', 'election', 'court', 'tribunal',
        'assembly', 'policy', 'nass', 'federal government', 'fg', 'politics'
    ],
    business: [
        'naira', 'cbn', 'bank', 'banks', 'market', 'economy', 'economic', 'oil', 'gas',
        'inflation', 'budget', 'revenue', 'tax', 'business', 'trade', 'stock', 'stocks',
        'startup', 'start-up', 'financing', 'funding', 'investment', 'investor', 'fintech'
    ],
    tech: [
        'tech', 'technology', 'ai', 'artificial intelligence', 'software', 'app', 'apps',
        'digital', 'internet', 'cyber', 'cybersecurity', 'telecom', 'telecoms', 'startup',
        'fintech', 'gadget', 'device', 'data', 'robot', 'cloud', 'developer'
    ],
    sports: [
        'sport', 'sports', 'football', 'super eagles', 'npfl', 'caf', 'fifa', 'goal',
        'match', 'coach', 'tennis', 'boxing', 'basketball', 'athletics', 'league', 'cup'
    ],
    entertainment: [
        'music', 'movie', 'movies', 'film', 'actor', 'actress', 'celeb', 'celebrity',
        'entertainment', 'showbiz', 'nollywood', 'afrobeats', 'album', 'concert', 'tv show'
    ]
};

function decodeEntities(value) {
    return String(value || '')
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>');
}

function stripHtml(value) {
    return decodeEntities(value)
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function summarise(text) {
    const cleanText = stripHtml(text);
    if (!cleanText) {
        return 'Tap through for the full report from the original publisher.';
    }

    if (cleanText.length <= 180) {
        return cleanText;
    }

    return `${cleanText.slice(0, 177).trim()}...`;
}

function extractTag(block, tagName) {
    const pattern = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
    const match = block.match(pattern);
    return match ? match[1].trim() : '';
}

function extractLink(block) {
    const atomLink = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
    if (atomLink) {
        return atomLink[1].trim();
    }

    return stripHtml(extractTag(block, 'link'));
}

function getCategoryScore(text, category) {
    return CATEGORY_RULES[category].reduce((score, keyword) => {
        const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = new RegExp(`(^|[^a-z0-9])${escapedKeyword}([^a-z0-9]|$)`, 'i');
        return score + (pattern.test(text) ? 1 : 0);
    }, 0);
}

function detectCategory(article) {
    const haystack = `${article.title} ${article.summary}`.toLowerCase();
    const sourceBoosts = {
        'TechCabal': { tech: 2, business: 1 },
        'Channels TV': { politics: 1 },
        'Punch': { politics: 1, sports: 1 },
        'Premium Times': { politics: 1, business: 1 }
    };

    let bestCategory = 'all';
    let bestScore = 0;

    Object.keys(CATEGORY_RULES).forEach((category) => {
        const sourceBoost = sourceBoosts[article.source]?.[category] || 0;
        const score = getCategoryScore(haystack, category) + sourceBoost;
        if (score > bestScore) {
            bestScore = score;
            bestCategory = category;
        }
    });

    return bestCategory;
}

function parseFeed(xml, feed) {
    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];

    return itemBlocks.slice(0, 8).map((block) => {
        const title = stripHtml(extractTag(block, 'title'));
        const description = extractTag(block, 'description') || extractTag(block, 'content:encoded') || extractTag(block, 'summary');
        const article = {
            title,
            summary: summarise(description),
            link: extractLink(block),
            source: feed.source,
            sourcePriority: feed.priority,
            publishedAt: stripHtml(extractTag(block, 'pubDate')) || stripHtml(extractTag(block, 'published')) || stripHtml(extractTag(block, 'updated')) || new Date().toISOString()
        };

        return {
            ...article,
            category: detectCategory(article)
        };
    }).filter((article) => article.title && article.link);
}

function dedupeArticles(articles) {
    const seen = new Set();

    return articles.filter((article) => {
        const key = `${article.link}|${article.title.toLowerCase()}`;
        if (seen.has(key)) {
            return false;
        }

        seen.add(key);
        return true;
    });
}

function sortArticles(articles) {
    return [...articles].sort((left, right) => {
        const rightTime = new Date(right.publishedAt).getTime();
        const leftTime = new Date(left.publishedAt).getTime();

        if (rightTime !== leftTime) {
            return rightTime - leftTime;
        }

        return right.sourcePriority - left.sourcePriority;
    });
}

async function fetchFeed(feed) {
    const response = await fetch(feed.url);
    if (!response.ok) {
        throw new Error(`Failed to fetch ${feed.source}`);
    }

    const xml = await response.text();
    return parseFeed(xml, feed);
}

export default async function handler(req, res) {
    try {
        const results = await Promise.allSettled(FEEDS.map((feed) => fetchFeed(feed)));
        const successfulFeeds = results.filter((result) => result.status === 'fulfilled');

        if (successfulFeeds.length === 0) {
            return res.status(502).json({ error: 'Unable to fetch RSS feeds right now.' });
        }

        const articles = sortArticles(
            dedupeArticles(successfulFeeds.flatMap((result) => result.value))
        );

        return res.status(200).json({
            articles,
            sourceCount: successfulFeeds.length
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || 'Unexpected server error.' });
    }
}
