# Search and AI discovery

The Worker sends public page content, titles, descriptions, canonical URLs and JSON-LD in the initial HTML, identically to browsers and crawlers. Public language versions have independent paths (`/en/`, `/de/about`, `/mn/guide`); Russian remains unprefixed. Translation coverage is checked per public page. A fully translated guide/home/about page stays indexable even if unrelated private registration text is awaiting translation. Pages with missing managed public copy remain noindex and are omitted from the sitemap/hreflang for that language until complete.

- Sitemap: https://syucai.me/sitemap.xml — public pages, published posts and approved masters only; archived masters and drafts disappear automatically.
- Robots: https://syucai.me/robots.txt — private API/account/admin paths excluded; public blog/profile JSON and image endpoints allowed so that JavaScript rendering can finish. JSON responses carry `X-Robots-Tag: noindex,follow`; allowing their retrieval does not make them search landing pages. Authentication remains the actual protection for private files.
- Guide: https://syucai.me/guide — visible formulas, worked example and FAQ. The calculator homepage keeps its two inputs.
- AI source map: https://syucai.me/llms.txt — public references and limitations. This is an optional convention, not a guarantee that AI services will use it.
- Schema: Organization, WebSite, WebPage plus relevant FAQPage/WebApplication/BlogPosting/Person. No invented ratings, outcome claims or review counts.
- Fully translated managed blog articles have independent language canonicals and sitemap entries. Untranslated or edited articles without matching translations retain their Russian canonical URL; a translated interface alone is not represented as a translated article.
- Private pages, personal calculation results and incomplete translations are noindex. Calculator input is never inserted into URLs, HTML metadata or analytics events.

## Owner actions after publishing

1. Add `syucai.me` as a **Domain property** in Google Search Console, verify ownership with the supplied DNS TXT record in Cloudflare, and submit `https://syucai.me/sitemap.xml` in Sitemaps. GA4 installation does not submit a site for indexing.
2. Inspect `/`, `/en/`, `/guide`, `/en/guide`, a live article and a published master with URL Inspection. Check the rendered HTML, chosen canonical and indexing status; request indexing for representative pages.
3. Add the site to Bing Webmaster Tools (Search Console import is available). Submit the same sitemap. This also improves discovery for services using Bing.
4. Watch Search Console impressions, actual search queries, countries, languages and clicks for several weeks. Choose new local-language articles from observed demand; this implementation does not claim measured keyword volumes.
5. Publish substantive original local-language material, maintain author/institute attribution, current dates, accurate qualifications and documented sources. Translate article bodies before creating indexed language equivalents. Seek relevant editorial links and institute/partner references; do not buy bulk links or generate near-identical city doorway pages.
6. Have a fluent speaker review important machine-translated pages. Keep complete catalogs and test mobile loading/readability. Monitor Core Web Vitals, crawl errors and expired event announcements.

No implementation can guarantee first place in search results or recommendations from an AI system. Discovery depends on indexing, query relevance, content quality, references and each service's independent ranking policies.

## Moderation and personal data

Only approved public profile fields enter page HTML and structured data. Diplomas, emails, drafts, pending/rejected/archived profiles and review evidence are never SEO content. Removing a card from the catalog returns 404 on its public page; cached search copies may take time to disappear. A logical removal from moderation lists is not an account-erasure request.

## Indexing exclusions checked on 30 November 2026

A read-only crawl of all 340 sitemap URLs found HTTP 200, self-referencing canonicals and indexable metadata on every URL. This checks technical eligibility, not Google's actual indexing decisions. Search Console example URLs and last-crawl dates are still needed to attribute individual reported exclusions.

- **Soft 404:** unknown routes formerly inherited the Cloudflare single-page-app HTTP 200 response. Unknown HTML fallback routes now render a genuine HTTP 404 with noindex, including localized unknown paths. Real assets and existing private routes retain their own responses. Missing or unpublished public profiles/posts already return 404.
- **Blocked by robots.txt:** private cabinets, moderation and administrative endpoints intentionally remain blocked. Read-only public blog/profile data needed by the browser is now crawlable. Authentication and file permissions remain enforced independently of robots.txt.
- **Alternate page with canonical:** query-string variants consolidate to clean public URLs. Russian-prefix/trailing-slash public variants and localized private-page aliases redirect to their normalized routes; private verification query parameters are preserved. The homepage aliases `/index` and `/index.html` redirect to `/`.

After deployment, inspect affected **public** URLs in Search Console with the live test and compare Google's selected canonical with the declared one. Request reindexing for representative corrected public pages and validate fixes for applicable issues. Do not request indexing for private pages, intentional duplicates or truly missing pages. Search Console reports may retain the old crawl result until Google revisits the URL.

### Search Console export reconciliation

The six uploaded exports contain 53 distinct URLs, last crawled on 24–29 November, before the 30 November crawl-rendering fix. Checking their current responses found:

| Reported exclusion | URLs | Current finding |
| --- | ---: | --- |
| noindex | 44 | All are translated blog articles, not private accounts. Every URL is now HTTP 200, indexable, self-canonical and present in the sitemap. |
| Soft 404 | 4 | `/en/blog`, `/nl/blog` and the Spanish/German versions of a published master profile. These are real pages, all currently HTTP 200/indexable; the public APIs they need for rendering are now allowed in robots.txt. |
| Blocked by robots.txt | 2 | `/account` and `/cabinet`: deliberate private-page exclusions. |
| Alternate with canonical | 1 | The English version of the same published master. The current declared canonical is its own English URL. Author-written profile content remains in its original language; Google may independently consolidate similar pages. |
| Google selected a different canonical | 1 | Russian Kyrgyzstan article, last crawled 25 November. Its current declared canonical is its own Russian URL. The export does not include Google's chosen canonical; inspect that separately if the issue remains after recrawl. |
| Crawled, not indexed | 1 | A public PNG blog image, not an HTML article. |

A read-only browser audit also recorded a startup defect: language-prefixed pages temporarily switched canonical to the Russian URL while JavaScript loaded the language catalog, then switched back. Startup now preserves the server-rendered language metadata until translation initialization is complete. Article metadata is updated when article content is available, rather than emitting a default Russian canonical during loading. Catalog manifest loading has a timeout, and calculator values typed before initialization are retained.

Regression checks delay both catalog and article responses and require the canonical to remain stable. After publishing, start Search Console validation for **noindex** and **soft 404**, and use URL Inspection/live testing plus Request Indexing for the Russian Kyrgyzstan article and the English master profile. Keep the two cabinets excluded. Indexability checks and stable declared canonicals do not guarantee Google's indexing or canonical selection.
