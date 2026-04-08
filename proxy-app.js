const API_ENDPOINT = '/api/rssNews';
const REFRESH_INTERVAL = 15 * 60 * 1000;

let currentCategory = 'all';
let autoRefreshTimer;
let allArticles = [];

document.addEventListener('DOMContentLoaded', () => {
    initApp();

    document.querySelectorAll('.tab').forEach((tab) => {
        tab.addEventListener('click', (event) => {
            document.querySelectorAll('.tab').forEach((node) => node.classList.remove('active'));
            event.currentTarget.classList.add('active');
            currentCategory = event.currentTarget.dataset.category;
            renderArticles();
        });
    });

    document.getElementById('refresh-btn').addEventListener('click', () => {
        fetchAndRenderNews();
    });
});

function initApp() {
    fetchAndRenderNews();
    startAutoRefresh();
}

function startAutoRefresh() {
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
    }

    autoRefreshTimer = setInterval(() => {
        fetchAndRenderNews();
    }, REFRESH_INTERVAL);
}

function renderSkeletons() {
    const feed = document.getElementById('news-feed');
    feed.innerHTML = '';

    for (let i = 0; i < 6; i += 1) {
        feed.innerHTML += `
            <div class="skeleton">
                <div class="skeleton-line skeleton-meta"></div>
                <div class="skeleton-line skeleton-title"></div>
                <div class="skeleton-line skeleton-text"></div>
                <div class="skeleton-line skeleton-text"></div>
                <div class="skeleton-line skeleton-text short"></div>
            </div>
        `;
    }
}

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function timeSince(dateString) {
    const date = new Date(dateString);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (Number.isNaN(date.getTime())) {
        return 'Latest';
    }

    const hours = seconds / 3600;
    if (hours >= 24) {
        return `${Math.floor(hours / 24)}d ago`;
    }
    if (hours >= 1) {
        return `${Math.floor(hours)}h ago`;
    }

    const minutes = seconds / 60;
    if (minutes >= 1) {
        return `${Math.floor(minutes)}m ago`;
    }

    return 'Just now';
}

function updateTimestamp(articleCount, sourceCount) {
    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    document.getElementById('last-updated').textContent = `Updated at ${timeString} | ${articleCount} stories from ${sourceCount} sources`;
}

function updateBreakingTicker(articles) {
    const recent = articles
        .filter((article) => {
            const publishedAt = new Date(article.publishedAt).getTime();
            return Date.now() - publishedAt <= 6 * 60 * 60 * 1000;
        })
        .slice(0, 8);

    const tickerEl = document.getElementById('breaking-news');
    if (recent.length > 0) {
        tickerEl.innerHTML = recent
            .map((article) => `&#8226; ${escapeHtml(article.title)}`)
            .join(' &nbsp;&nbsp;&nbsp; ');
        return;
    }

    tickerEl.textContent = 'Fresh headlines from Nigeria will appear here as feeds update.';
}

function getVisibleArticles() {
    if (currentCategory === 'all') {
        return allArticles;
    }

    return allArticles.filter((article) => article.category === currentCategory);
}

function renderArticles() {
    const visibleArticles = getVisibleArticles();
    const feed = document.getElementById('news-feed');

    if (visibleArticles.length === 0) {
        feed.innerHTML = `
            <div class="news-card empty-state">
                <h3>No stories matched this tab.</h3>
                <p>Try another category or refresh for newer headlines from Nigerian publishers.</p>
            </div>
        `;
        return;
    }

    feed.innerHTML = visibleArticles.map((article) => `
        <article class="news-card">
            <div class="card-meta">
                <span>${escapeHtml(article.source)}</span>
                <span class="card-time">${escapeHtml(timeSince(article.publishedAt))}</span>
            </div>
            <h2 class="card-title">${escapeHtml(article.title)}</h2>
            <p class="card-summary">${escapeHtml(article.summary)}</p>
            <a class="card-link" href="${escapeHtml(article.link)}" target="_blank" rel="noopener noreferrer">Read full story</a>
        </article>
    `).join('');
}

async function fetchAndRenderNews() {
    renderSkeletons();

    try {
        const response = await fetch(API_ENDPOINT);
        if (!response.ok) {
            throw new Error('Failed to fetch RSS news');
        }

        const data = await response.json();
        allArticles = Array.isArray(data.articles) ? data.articles : [];

        updateBreakingTicker(allArticles);
        updateTimestamp(allArticles.length, data.sourceCount || 0);
        renderArticles();
    } catch (error) {
        console.error(error);
        document.getElementById('breaking-news').textContent = 'Feed refresh failed. Refresh and try again.';
        document.getElementById('news-feed').innerHTML = `
            <div class="news-card empty-state">
                <h3>Unable to load the news right now.</h3>
                <p>The Nigerian RSS feeds did not respond cleanly. Please refresh in a moment.</p>
            </div>
        `;
    }
}
