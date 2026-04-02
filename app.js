const API_ENDPOINT = '/api/fetchNews';
const REFRESH_INTERVAL = 30 * 60 * 1000; // 30 minutes

let currentCategory = 'general';
let autoRefreshTimer;

document.addEventListener('DOMContentLoaded', () => {
    initApp();
    
    // Event Listeners
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            currentCategory = e.target.dataset.category;
            fetchAndRenderNews(currentCategory);
        });
    });

    document.getElementById('refresh-btn').addEventListener('click', () => {
        fetchAndRenderNews(currentCategory);
    });
});

function initApp() {
    fetchAndRenderNews(currentCategory);
    startAutoRefresh();
}

function startAutoRefresh() {
    if(autoRefreshTimer) clearInterval(autoRefreshTimer);
    autoRefreshTimer = setInterval(() => {
        fetchAndRenderNews(currentCategory);
    }, REFRESH_INTERVAL);
}

function updateTimestamp() {
    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    document.getElementById('last-updated').textContent = `Updated at ${timeString}`;
}

function renderSkeletons() {
    const feed = document.getElementById('news-feed');
    feed.innerHTML = '';
    for(let i=0; i<5; i++) {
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

function timeSince(dateString) {
    const date = new Date(dateString);
    const seconds = Math.floor((new Date() - date) / 1000);
    let interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + "h ago";
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + "m ago";
    return "Just now";
}

function updateBreakingTicker(articles) {
    const now = new Date();
    const breaking = articles.filter(a => {
        const publishedAt = new Date(a.publishedAt);
        const hoursOld = (now - publishedAt) / (1000 * 60 * 60);
        return hoursOld <= 2;
    });

    const tickerEl = document.getElementById('breaking-news');
    if (breaking.length > 0) {
        tickerEl.innerHTML = breaking.map(a => `• ${a.title} `).join(' &nbsp;&nbsp;&nbsp; ');
    } else {
        tickerEl.textContent = "No breaking news in the last 2 hours.";
    }
}

async function fetchAndRenderNews(category) {
    renderSkeletons();
    
    try {
        const res = await fetch(`${API_ENDPOINT}?category=${category}`);
        if (!res.ok) throw new Error('Failed to fetch news');
        
        const data = await res.json();
        
        if (data.articles && data.articles.length > 0) {
            updateBreakingTicker(data.articles);
            const feed = document.getElementById('news-feed');
            feed.innerHTML = data.articles.map(article => `
                <article class="news-card">
                    <div class="card-meta">
                        <span>${article.source}</span>
                        <span class="card-time">${timeSince(article.publishedAt)}</span>
                    </div>
                    <h2 class="card-title">${article.title}</h2>
                    <p class="card-summary">${article.summary}</p>
                </article>
            `).join('');
            updateTimestamp();
        } else {
            document.getElementById('news-feed').innerHTML = '<p>No news found for this category at the moment.</p>';
        }
    } catch (error) {
        console.error(error);
        document.getElementById('news-feed').innerHTML = `
            <div class="news-card" style="text-align:center; color: var(--accent-color);">
                <h3>Unable to load the news.</h3>
                <p>Please check your connection and try again.</p>
            </div>
        `;
    }
}