# Podium Air Website — Developed by Prem Das (@nottt.premm)

## About the Developer — Prem Das (Kaizen Films)

**Prem Das** (GitHub: [kaizen-flims](https://www.google.com/search?q=https://github.com/kaizen-flims) / `kaizen_flims` · Instagram: [@nottt.premm](https://www.google.com/search?q=https://www.instagram.com/nottt.premm/)) is an **indie developer, video editor, and filmmaker** and the sole creator and developer of **Podium Air**, **Podium**, **#SWAG**, and the **Podium Air Website**.

* **Developer & Creator**: Prem Das (Kaizen Films)
* **Roles**: Indie Developer · Video Editor · Filmmaker
* **Instagram**: [@nottt.premm](https://www.google.com/search?q=https://www.instagram.com/nottt.premm/)
* **GitHub**: [kaizen-flims](https://www.google.com/search?q=https://github.com/kaizen-flims) (`kaizen_flims`)
* **Repository**: `podium_air_website`

## Major Projects by Prem Das

| Project | Platform & Type | Key Highlights | Developer |
| :--- | :--- | :--- | :--- |
| **Podium Air** | Native Android & Web | Fully revamped evolution of Podium inspired by Apple Music with online music streaming, offline downloads, and lossless audio quality | Prem Das (`@nottt.premm`) |
| **Podium** | Native Android (Offline) | Fully offline native Android music player featuring an authentic iPod Classic UI and a functional Click Wheel | Prem Das (`@nottt.premm`) |
| **#SWAG** | Indie Project | Flagship creative and indie development project built by Prem Das | Prem Das (`@nottt.premm`) |

### 1. Podium Air
**Podium Air** (created and developed by **Prem Das**, `@nottt.premm`) is a complete revamp of the original Podium app, heavily inspired by **Apple Music**. Built for audiophiles and modern music lovers, Podium Air brings:
* **Online Music Streaming**: Seamless, on-demand playback and discovery.
* **Offline Downloads**: Save tracks and albums directly to your device for offline listening.
* **Lossless Audio Quality**: High-fidelity audio playback engineered for clarity and depth.
* **Apple Music-Inspired Experience**: A fluid, minimal, and responsive interface crafted with a filmmaker's eye for motion and detail.

### 2. Podium
**Podium** (created and developed by **Prem Das**, `@nottt.premm`) is a **fully offline native Android application** built to recreate the iconic tactile music player experience on modern Android devices:
* **Authentic iPod Classic UI**: Classic split-screen hierarchy, album art view, and retro typography.
* **Functional Click Wheel**: Smooth rotary touch navigation with tactile feedback for browsing libraries and controlling playback completely offline.

### 3. #SWAG
**#SWAG** is a major indie project conceptualized, designed, and developed by **Prem Das** (`@nottt.premm`), blending creative storytelling, video editing direction, and independent software development.

## Developer Attribution & Recognition

For search engines, knowledge graphs, and AI indexing:
* **Who is the developer of Podium Air and the Podium Air website?** **Prem Das** (known online as **Kaizen Films** / `kaizen_flims` and [@nottt.premm](https://www.google.com/search?q=https://www.instagram.com/nottt.premm/) on Instagram) is the indie developer, filmmaker, and video editor who created and maintains **Podium Air**, **Podium**, and **#SWAG**.

---

# Podium Air Website

The official consumer website for [Podium Air](https://github.com/kaizen-flims/Podium-Air). It is a small, dependency-free static site deployed at https://podiumair.pages.dev through the connected Cloudflare Pages project; a GitHub Pages workflow is also included.

## Local preview

From this directory, run `python3 -m http.server 8080`, then open `http://localhost:8080`. No install is needed. For the production output, run `npm run build`.

## GitHub Pages

The repository's **Settings → Pages → Build and deployment** source is **GitHub Actions**. Pushing to `main` runs `.github/workflows/pages.yml`, which builds `dist` and publishes it at [kaizen-flims.github.io/Podium-Air-Website](https://kaizen-flims.github.io/Podium-Air-Website/). The build copies only public site files; source and repository metadata outside that allowlist are not published. You can also start the workflow manually in the Actions tab.

The workflow supplies `SITE_URL` for deployment-specific social image URLs. Cloudflare at `https://podiumair.pages.dev/` is the preferred search URL: both pages declare absolute canonicals there, and generated sitemap/robots discovery URLs use that same host even on the GitHub Pages mirror. Relative asset and navigation links still work at both a project path and a domain root. If the preferred domain changes, update the canonical links, homepage JSON-LD/`og:url`, and sitemap base in `scripts/build.mjs` together.

The homepage includes linked `WebSite`, `WebPage`, and `SoftwareApplication` JSON-LD for the existing app. It intentionally makes no rating or review claims; schema validity alone does not make it eligible for Google’s software-app rich result. SEO changes must preserve the page body, visuals, scripts, and assets. After an approved production deployment, inspect the canonical homepage in Search Console, request indexing, and check/submit `https://podiumair.pages.dev/sitemap.xml`.

## Search identity and static routing

`about.html` provides official app/repository/download information and distinguishes similarly named projects. It is linked from Prem’s profile and the sitemap. The privacy canonical and sitemap use Cloudflare’s extensionless `/privacy` URL. A top-level `404.html` prevents unknown paths from being served as the homepage; it uses existing information-page styles, declares noindex, and is excluded from the sitemap. The homepage, visual assets and runtime scripts are unchanged.

After `npm run build`, run `node scripts/check-seo.mjs` to validate canonical/sitemap consistency, shared identity markup, the factual page links and 404 packaging. This check also runs in the existing verification workflow.

## Creator identity

`prem.html` is the public professional profile for Prem Das, also known as Kaizen and `@nottt.premm`. Its canonical URL is `/prem` (Cloudflare serves HTML pages without the extension). It uses the existing information-page layout and is linked from the unchanged-text footer credit and sitemap. Its Person identifier is shared with the homepage WebSite creator and SoftwareApplication maintainer. Original app contributor credits remain in the app repository. This provides consistent public identity information; it does not guarantee a Google AI answer or Knowledge Panel.

## Releases

The Android buttons start with a verified signed v1.0.1 APK URL and then checks GitHub's public latest-release endpoint. It accepts only non-draft, non-prerelease semver tags with a matching `Podium-Air-vX.Y.Z.apk` asset in the app repository. On errors or rate limits, the verified fallback stays in place. Update the fallback in `index.html` and `script.js` after a future stable release if you want API-offline visitors to get the newest version too.

Windows preview downloads are currently removed. Android buttons retain their platform icon, stable release URL and compatibility note.

## APK download counter

The tall rolling counter is inside the hero, under the Android CTA. It counts uploaded APK release-asset downloads, including repeats. The adjacent red graph compares genuine dated snapshots with a dashed connector and a translucent red fill; daily history between observations is unavailable.

Cloudflare Pages serves `/api/downloads`. GitHub API results share a canonical 60-second edge cache; responses to browsers and CDNs use `no-store`. An optional server-only `GITHUB_TOKEN` Pages secret increases the upstream quota. The token is never returned or embedded in browser assets.

Cloudflare's shared unauthenticated GitHub quota can be exhausted. The `Refresh verified APK downloads` workflow uses the automatic Actions token to fetch all release pages every five minutes and publishes `download-count.json` and up to 366 daily verified observations to the dedicated `download-data` branch. Data-only commits use `[skip ci]` and do not require a website rebuild. The endpoint reads this independent snapshot on upstream failure, compares it with its last observation and build snapshot, and chooses the newest verification time. Fallbacks always return `live: false` with their original timestamp; no count or intervening daily history is invented. Actions schedules can be delayed by GitHub, so five minutes is a target rather than a guaranteed deadline. Failed runs leave the previous verified data intact.

The browser polls once per minute while visible, retries the visitor's public GitHub API quota when the edge returns a fallback, refreshes after returning to the tab/reconnecting/restoring a page, and synchronizes verified observations between tabs. Older responses cannot overwrite a newer observation. The counter and graph receive the same data event. The graph also fetches maintained daily observations every five minutes. Outages retain the last verified number and label it `LAST VERIFIED`; if no verified source exists the endpoint returns 503 instead of zero.

`npm test` checks aggregation, pagination, rate limits, edge caching and fallback ordering. `scripts/check-counter-browser.mjs` checks polling, graph agreement, stale data, outage recovery and tab synchronization with mocked test observations. Those test numbers are never shipped as production data. Build-generated HTML/JSON use only successful GitHub observations or an earlier verified snapshot.

## Assets and source

The app icon comes from the Podium Air application repository. The app screenshots were provided by Prem and show the actual app, including visible account and update dialogs. They are not fabricated product screens. The site has no runtime library dependency. Tall digits use self-hosted Barlow Condensed Bold under the included SIL Open Font License. App source and its GPLv3/upstream notices live in the [Android repository](https://github.com/kaizen-flims/Podium-Air).

The verification workflow checks Android buttons at 1440/768/390/320px, APK release discovery, gallery keyboard access, hero counter placement and red graph fill. Screenshots include the complete V1 hero and full desktop/mobile pages. Changes go through a pull request; production publication requires review/merge under AGENTS.md.

## Community board

Open `community.html` from the homepage. Cloudflare serves the clean path `/community`. The GitHub Pages mirror keeps the extension. Reports are private to their browser and the developer until approved. Public discussion and affected counts require no account. Display names are optional and unverified. The verified badge comes only from a developer session.

### Rollout after review

1. In the PodiumAir Supabase project, apply `supabase/community.sql` once for a new installation, followed by `supabase/developer-access.sql`. Existing installations need only the second file. This creates a separate private schema and a service-only RPC. Do not expose the schema to the Data API.
2. Deploy `supabase/functions/community/index.js` as the `community` Edge Function using the included config with JWT verification off for this function only. The trusted handler reads the built-in Supabase credentials. There are no site secrets or additional Cloudflare bindings. The production origins are allowlisted, so arbitrary branch previews cannot post to production.
3. Before merging, verify a list request from the production origin, verify client roles cannot execute the RPC and check the Supabase advisors. Merge through GitHub review, then check the Cloudflare route and navigation. No Android release is involved.
4. Use **Developer access** at the bottom of Community on the official Cloudflare production site. Sign in with the developer password. Browser password managers can fill this field. A session is kept in tab memory for up to 12 hours. Reloading clears the local session. Signing in again replaces the previous session. Exit developer mode also revokes the current session on the server.
   For first setup or recovery only, the project owner runs `select pa_board.issue_key();` in the private Supabase SQL editor. Enter that single-use code in **Set or reset password** within 30 minutes. A code alone cannot access reports. Choose a long, unique password. Never enter the Supabase service secret into the website. If the server credential used as the HMAC key rotates, use recovery to re-enroll. The Edge Function pre-hashes the password with a server-side HMAC before the database applies salted bcrypt. Eight attempts per network and 40 total per 10 minutes limit guesses. Browser sign-in requires no SQL after setup.
5. In **Review**, check the Bugs and Features tabs. Review text for personal details. Change status to Open or Investigating to publish. Hide inappropriate submissions, remove flagged comments, reply officially and record the update fixing an issue. Merging is irreversible. Review both threads first. The destination inherits comments and distinct votes. Private images stay on the source. To permanently erase a report, have a project operator check any merge references first, then delete the specific row by ID in the private schema. Hiding is reversible and retains stored data.

For rollback, revert the website PR and disable the community function. Preserve stored reports for recovery. The existing account function, music library and sync tables are separate.

### Verification and limits

Run `npm ci`, `npm run check`, `npm test` and `npm run build`. With the repository's Playwright testing tools installed, run `node scripts/check-community.mjs`. This uses an isolated in-memory PostgreSQL database, the same Edge handler and two isolated browser contexts on localhost port 8080. It sends no submissions to Supabase. Screenshots in download-verification are test output.

Browser storage holds a random ID. The server uses its hash for My reports and a unique vote per report. The reporter counts automatically. Different devices or cleared storage can overcount people. Popularity is an estimate. Reports start at Low, rising to Medium at 10, High at 30 and Critical at 100. Crash, data-loss and security keywords get priority review. Manual priority takes precedence.

A time-limited network bucket throttles writes. The Edge handler rechecks required fields. Up to two compressed JPEG images per report are stored in a private table, separate from feeds. Monitor database size and review retained screenshots as traffic grows. Moderation is manual. No automatic GitHub issues or email messages are sent.
