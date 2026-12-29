# Noel Atelier — Secret Santa Webapp

A luxury holiday Secret Santa web application designed for single-container deployment on **Portainer** from GitHub.

## Features

- **Admin Host Studio**: Create multiple Secret Santa groups with budget, exchange date, venue details, and selectable holiday palettes (*Midnight Pine & Gold*, *Winter Frost & Silver*, *Velvet Crimson*).
- **Unique Login Codes**: Add participant names (individually or in bulk) to generate unique `NOEL-XXXX-XXXX` invite codes, one-click shareable claim links, and optional SMTP email invites.
- **Private Account Onboarding & Admin Password Reset**: Guests claim their code with email & password. Hosts can generate one-time 24-hour password reset links without needing SMTP.
- **Interactive Wax-Seal Reveal**: Guests break the embossed gold wax seal to reveal who they are buying for, view their recipient's wishlist and sizing/preference hints, and privately track their gift status (`Planning` → `Bought` → `Wrapped`) and spend against the group budget.
- **Curated Wishlist Screen**: Dedicated screen to add/edit/delete wishes with descriptions, clickable web links with **Smart URL Auto-Fill** (OpenGraph title/description/price/image), **local photo uploads**, and Likes/Dislikes/Sizing hints.
- **Anonymous Nudge & Santa Q&A**: Santas can send a one-click anonymous wishlist nudge or ask anonymous questions, and recipients can reply from their wishlist screen.
- **Group Noticeboard**: Shared holiday bulletin board for party arrival times, dress codes, potluck sign-ups, and pinned host announcements.
- **Couple Exclusions & Clone Next Year**: Backtracking derangement solver respects mutual exclusions, and **Clone Next Year** automatically prevents anyone from drawing the same person two years in a row.
- **Post-Exchange "Big Reveal" Mode**: Admin toggle after Christmas Day that unlocks a celebratory recap showing who bought for whom.
- **One-Click SQLite Backup & Optional Notifications**: Download a consistent database backup from Admin Studio, and optionally enable SMTP email or Discord/Slack/ntfy webhooks via Portainer environment variables.

## Deploying in Portainer (from GitHub)

1. Push this repository to GitHub.
2. Open **Portainer** → **Stacks** → **Add stack**.
3. Name your stack (e.g. `secret-santa`) and choose **Repository** as the build method.
4. Enter your GitHub repository URL and branch (e.g. `main`), with Compose path `docker-compose.yml`.
5. Under **Environment variables**, optionally configure `APP_PORT`, `APP_BASE_URL`, `JWT_SECRET`, `ADMIN_*`, `SMTP_*`, and `WEBHOOK_URL` (see `.env.example`).
6. Click **Deploy the stack**.

All data (SQLite database + uploaded wishlist photos) is stored inside the persistent Docker volume `secret_santa_data` (`/app/data`).

## Local Development

```bash
npm run install:all
npm run build
npm start
```
