# 03 – Google Search Console

Goal: prove to Google we own egcomfort.com, hand it the sitemap, and ask it to index the 4 main pages.

Note: the site already contains a Google HTML verification file (`google4845f51f215670c1.html`). That means someone may already have a **URL-prefix** property for `https://egcomfort.com/`. That's fine. We still add the **Domain** property below, because it covers http/https and www in one place.

---

## 1. Add the Domain property

1. Go to **search.google.com/search-console**. Sign in with the business Google account (same one as the Business Profile).
2. Top-left property menu → **Add property**.
3. Choose the left box, **Domain**. Type `egcomfort.com` (no https, no www). Click **Continue**.
4. Google shows a **TXT record** starting with `google-site-verification=`. Click **Copy**.
5. Send that value to the person who manages the domain in Squarespace, with this note:

> Please ADD one DNS record for egcomfort.com in Squarespace (Domains → egcomfort.com → DNS → DNS Settings → Add record):
> - Type: **TXT**
> - Host: **@**
> - Data / Value: **google-site-verification=…** (the full value I sent)
> - TTL: default
>
> Don't change or delete any existing records. They keep the website and email working.

6. Once they confirm it's added, go back to Search Console and click **Verify**. If it fails, wait an hour and try again (DNS can take up to a day).
7. Leave the TXT record in place forever. Removing it un-verifies the property.

## 2. Submit the sitemap

1. Select the `egcomfort.com` Domain property.
2. Left menu → **Sitemaps**.
3. Under "Add a new sitemap" enter: `https://egcomfort.com/sitemap.xml` → **Submit**.
4. Status should read **Success** and "Discovered pages: 6" (home, 3 service pages, privacy, terms). "Couldn't fetch" right after submitting is common; check again tomorrow.

## 3. Request indexing for the 4 main pages

For each URL below:
1. Paste it in the **search bar at the top** ("Inspect any URL") → Enter.
2. Wait for the result. "URL is not on Google" is normal for a new site.
3. Click **Request indexing**. Wait about a minute until "Indexing requested."

URLs:
- `https://egcomfort.com/`
- `https://egcomfort.com/aeroseal-duct-sealing-dallas`
- `https://egcomfort.com/duct-leakage-testing-dallas`
- `https://egcomfort.com/hvac-partners`

Google limits these requests to a handful per day. Four is fine.

**About the old .html addresses:** links like `egcomfort.com/hvac-partners.html` now redirect to the clean address (`/hvac-partners`). That's normal and intended. If Search Console lists an `.html` address as "Page with redirect," ignore it. Never request indexing for the `.html` versions.

## 4. What to check in one week

1. **Pages** (left menu → Indexing → Pages): the 4 main URLs should move to **Indexed**. Privacy and terms may follow later.
2. **Sitemaps:** still "Success."
3. **Why pages aren't indexed:** only "Page with redirect" (the old .html links) or "Alternate page with proper canonical tag" are expected. Anything else ("Server error," "Not found (404)," "Blocked by robots.txt") → send Claude a screenshot.
4. **Performance:** first search impressions appear. Note the top queries. It will be small for the first month; that's normal.
5. **Experience / Core Web Vitals:** probably "Not enough data" for weeks. Normal.
6. Settings → **Users and permissions:** make sure at least two of you are Owners, so access doesn't depend on one login.
