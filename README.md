# TeamDesk

*Every leave, every target, one desk.*

The web app of **TeamDesk**, the internal HR and work app for Contify. It is a React single-page app that runs on desktop and phone. People apply for leave, fill in their daily work, log their time, check in and out, and their assistant managers and managers approve, track and export it all.

The API lives in [leave-tracker-backend](https://github.com/Mohan-Kumar-Dalei/leave-tracker-backend).

## What is in the app

| Section | For everyone | For assistant managers, managers and HR |
| --- | --- | --- |
| **Home** | Dashboard: greeting, weather sky, profile card with check-in, leave balances, upcoming and past leaves and holidays | Overview: pending requests, who is away, coming holidays, leave used by type |
| **Leave Tracker** | Apply leave (full, half or several days), my requests, leave totals | Leave requests to approve, team calendar (Leave and Attendance tabs), upcoming and past, totals |
| **Work Tracker** | My work: today's targets, what was achieved, counts and comments (Content Integration only) | Set targets, the department sheet, reports, Excel and CSV export |
| **Time Tracker** | Time logs with a timer and a week view, timesheets, reports | Timesheet approvals, projects and jobs, team reports with Excel export |
| **Attendance** | Check-in and check-out, my month, regularization requests | Team attendance board, regularization approvals, month export |
| **Department / People** | Department team, department tree and employee tree | Organisation, my department (invites, join requests), employees |
| **Profile** | Photo, details, Gmail link for leave mails, password | Setup: leave types and holidays |

## Architecture

![System architecture](docs/diagrams/architecture.png)

- **AWS Amplify** builds the app on every push to `main` and serves it through CloudFront with the security headers in `customHttp.yml`.
- Amplify rewrites `/api/*` to the API server, so no API address is built into the app and the session stays in httpOnly cookies on one origin.
- In development, Vite does the same: `/api` is forwarded to `http://localhost:5000`.
- A server-sent events stream (`src/hooks/useLiveUpdates.js`) tells open tabs what changed, and React Query refetches it.

## Tech stack

### Core

| Tool | Version | Used for |
| --- | --- | --- |
| React | 19 | The UI |
| Vite | 8 | Dev server with hot reload, the `/api` proxy and the production build (code split per page) |
| Tailwind CSS | 4 (`@tailwindcss/vite`) | Styling with design tokens in `src/index.css`, container queries for cards that fit their space, dark mode |
| React Router | 7 | Each person's pages live under their own address, such as `/employee/CON-030/time` or `/employee/assistantmanager/CON-001/attendance/team` |

### Data and forms

| Package | Used for |
| --- | --- |
| `@tanstack/react-query` 5 | Server data: caching, background refetch, prefetching the next page, keeping the previous page while the next loads |
| `react-hook-form` | Forms that check themselves as you type and show the error under each field |
| `zod` 4 + `@hookform/resolvers` | The same validation rules as the API, in the browser |
| Fetch API (`src/lib/api.js`) | One small client: same-origin cookies, one shared token refresh on a 401, then the request is retried |
| `EventSource` | Live updates from the API (server-sent events) |

### Look and feel

| Package | Used for |
| --- | --- |
| `framer-motion` | Small animations: status badges, toasts, list changes |
| `lucide-react` | Icons |
| `@fontsource-variable/geist` | The Geist font, self-hosted (no request to Google Fonts) |
| Canvas | The dashboard's animated sky (clouds, sun, rain and lightning by the live weather) and the 3D bars of the work report |
| `dompurify` | Cleans mail HTML (signatures) before it is shown in previews |

### Hosting

| Tool | Used for |
| --- | --- |
| AWS Amplify | Build on push, CloudFront CDN, HTTPS, the `/api` rewrite, security headers from `customHttp.yml` |
| GitHub | Source code; `main` is what is live |

## How the work is organised

![Work structure](docs/diagrams/work-structure.png)

The app shows each person the sections and tabs of their role. Requests (leave, timesheets, attendance regularizations) go to the assistant manager above the person, or to the manager, and every decision appears for the person at once.

## Security in the browser

![Security in layers](docs/diagrams/security-layers.png)

| Control | How it works | Protects against |
| --- | --- | --- |
| No tokens in JavaScript | The session lives in httpOnly, SameSite=Strict cookies set by the API; the app never reads or stores a token | Token theft through cross-site scripting |
| One origin | Amplify rewrites `/api` to the server, so cookies are first-party and never sent to other sites | Cross-site request forgery, third-party cookie problems |
| Content Security Policy | `customHttp.yml`: scripts, fonts and data only from the app itself (`script-src 'self'`), `object-src 'none'`, `frame-ancestors 'none'` | Injected scripts, clickjacking |
| Other headers | HSTS for a year, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy, a `Permissions-Policy` that blocks camera and microphone | Downgrade to HTTP, framing, MIME sniffing, leaking addresses in the referrer |
| HTML cleaning | Mail HTML is passed through DOMPurify before it is shown | Stored cross-site scripting through signatures |
| No raw HTML elsewhere | Everything else is rendered as React text, which escapes it | Cross-site scripting through names, reasons and comments |
| Same rules as the server | Forms use the same Zod rules as the API; the API checks everything again | Bad data reaching the server (the API is still the final check) |
| Self-hosted font and server-side weather | No calls to Google Fonts or the weather service from the browser; a shared location is rounded on the server | Tracking by third parties |
| No secrets in the build | Nothing secret is built into the app; for each photo upload the API sends the public ImageKit key with a one-time signature | Leaked keys being misused |

## Project structure

```
src/
  App.jsx            Routes: public pages, then each person's area by position
  main.jsx           React root, React Query client, theme
  index.css          Tailwind and the design tokens (colours, radius, shadows, dark mode)
  components/        App shell (sidebar, tabs, phone bar), dialogs, selects, calendar,
                     apply leave, review list, org trees, sky banner, toasts, shared UI (ui.jsx)
  hooks/             useLiveUpdates (SSE), useAppPath, useSlider (tab pills)
  lib/               api client, auth context, dates, forms, home (addresses by role),
                     pageLoaders and prefetch (code split and data prefetch), theme, toast
  pages/
    employee/        Dashboard and my requests
    admin/           Overview, leave requests, employees, upcoming and past, setup
    org/             Organisation, my department, register and join pages
    work/            Work Tracker: my work, sheet, targets, report
    time/            Time Tracker: time logs, timesheets, approvals, projects, reports
    attendance/      Attendance: my attendance, regularizations, team board, calendar grid
    auth/            Sign in, forgot and reset password
customHttp.yml       Security headers on Amplify
vite.config.js       React and Tailwind plugins, the /api proxy
```

## Design

Simple and light, close to the HR tools people already know (Zoho People):

- Soft grey page `#F5F6F8`, white cards, ink `#12141A`, one blue accent `#2F5BEA` for actions; green for present and approved, red for absent and rejected, amber for pending.
- A dark navy rail on the left on desktop, the open section's pages as tabs along the top, and a bottom bar on phones.
- Geist for all text, with tabular figures for numbers. Light and dark themes.

Colours are tokens at the top of `src/index.css`. Change them there and the whole app follows.

## Run it locally

Start the backend first, then:

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Vite forwards `/api` to `http://localhost:5000`.

```bash
npm run build
```

The build goes to `dist/`.

## Build and deploy

![Build and deploy](docs/diagrams/deploy-flow.png)

Work happens on the `work-tracker` branch. After it is checked locally and approved, `main` is fast-forwarded and pushed, and Amplify builds and publishes it by itself.
