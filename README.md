# SAURON · AI Posture Corrector and Analyzer

SAURON measures desk posture and screen proximity in your browser. It stores measured time intervals in PostgreSQL. The Next.js app shows trends, a weekly score, friend rankings, reminders and an optional Ollama coach.

## Local setup

Tested with Node 22.14 and PostgreSQL 16. Install dependencies with `npm ci`, then copy `env.example` to `.env.local` and set DATABASE_URL to your database. The Next.js process reads this file. Set the same variable in your shell for psql, which does not load it automatically.

**Choose one database command** from the repository root. Both use psql relative includes and require PostgreSQL's btree_gist extension. The database owner can preinstall the extension if the migration role cannot.

| Database | Command |
|---|---|
| New, empty database | `psql "$DATABASE_URL" -X -f Database.sql` |
| Original schema from 49d8a7b | Back up the database, stop old writers and run `psql "$DATABASE_URL" -X -f db/upgrade.sql` |

The upgrade runs in a transaction. It stops on duplicate normalized emails so owners can resolve them without silently merging accounts. It copies previous bios once and links friends with matching accounts. Legacy history, friend records and score columns remain intact for reconciliation. Old durations and alert counts cannot establish the fraction of time spent upright, so the new dashboard and rankings start with fresh observations. If a rollback is needed, stop writes and restore the matching application and database backup together.

Users sign in again after upgrading. Old SHA-256 passwords migrate on successful login. Accounts with plaintext or placeholder credentials require an independently verified password reset. There is no self-service recovery flow. Production uses Secure cookies and requires HTTPS.

Run `npm run dev` and visit [localhost:3000](http://localhost:3000). For optional chat, run Ollama on the server with the model named by LOCAL_LLM_MODEL. An unavailable model triggers fallback messages without caching generic weekly advice.

## Monitoring and privacy

1. Select an activity, click Start and allow the camera. Use a secure context with WebGL. MediaPipe downloads the versioned pose model from Google on first use. Video and landmarks stay in the browser.
2. Face the camera with both ears and shoulders visible. Hold a comfortable upright position for 30 stable frames. Stop and restart to recalibrate.
3. Keep Monitor visible. Missing poses and long frame gaps pause measurement. Navigating away stops the camera. A short unsent interval can be lost if the tab crashes.
4. Only account-bound, timed observations with activity and posture flags are submitted. Failed uploads retry from browser storage while Monitor is open. Samples older than 24 hours, future samples beyond five seconds of clock tolerance, and overlaps are rejected. Keep your device clock synchronized.
5. Reminders run across pages while the app is open. Settings are local to the account and browser. Browser background throttling can delay alerts.

## Reading your results

The **7-day score** is 100 times the fraction of valid observed seconds with both good posture and adequate distance, rounded to a whole number. It appears after 60 seconds of observations in the latest 168 hours. Simultaneous issues count once. A minute with 45 good seconds earns 75. With no qualifying data, the app shows a dash and excludes the user from rankings. The score changes as new observations arrive and old ones expire.

The **24-hour dashboard** measures activity and issues in elapsed time. The hourly line shows the percentage of tracked time affected, with gaps for unobserved hours. The underlying API returns seconds. Both leaderboards use the same PostgreSQL view as the score. The global API returns ranked usernames and scores to signed-in users. Scores depend on client measurements and should be treated as personal feedback.

Chat requests include up to six recent successful exchanges and seven-day aggregate posture metrics. Your configured model server receives this context. Weekly recommendations use aggregate measurements and expire after seven days.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Integration checks are opt-in. Use a **disposable** database with the new schema for the following commands.

```sh
TEST_POSTGRES=1 npm test
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f tests/identity.sql -f tests/observations.sql -f tests/quality.sql
```

The separate `tests/upgrade.sql` test inserts fixtures and commits a migration twice. Run it only on a disposable database initialized with the original 49d8a7b schema. Before release, check physical camera calibration, lighting and distances on representative devices. Verify system notifications, speech and your configured Ollama model.

## Contributors and Contributions

Use this section to clearly show who built what. This is useful for recruiters, reviewers, and team grading.

### Team Contributions

### @gurkarangill07
- Name: Gurkaran
- Role: Product Lead, Frontend Engineer, Integration
- Key contributions:
  - Proposed the core app concept and feature direction from scratch.
  - Designed and implemented the frontend experience across the major product surfaces.
  - Implemented current score display logic and dashboard-facing score behavior.
  - Implemented the auto-updating time behavior on dashboard and live monitor views.
  - Implemented reminders page UI behavior, including popup reminder interactions.
  - Integrated the Ask Me Anything chatbot UI with backend APIs.
  - Connected frontend flows to teammate-built backend APIs across key features.
- Proof:
  - PRs: https://github.com/OmidRahmanian/Hackathon/pulls?q=is%3Apr+author%3Agurkarangill07
  - Commits: https://github.com/OmidRahmanian/Hackathon/commits/main/?author=gurkarangill07

### @SahandSZH
- Name: Sahand
- Role: Backend, AI Logic, Data Integration
- Key contributions:
  - Implemented backend APIs used to connect frontend flows to the data layer.
  - Built backend logic for AI Coach and weekly AI recommendations.
  - Set up PostgreSQL backend integration and related API plumbing.
  - Implemented backend logic for friends leaderboard behavior.
  - Contributed to database-related backend work with Omid.
- Proof:
  - PRs: https://github.com/OmidRahmanian/Hackathon/pulls?q=is%3Apr+author%3ASahandSZH
  - Commits: https://github.com/OmidRahmanian/Hackathon/commits/main/?author=SahandSZH

### @OmidRahmanian
- Name: Omid
- Role: Computer Vision, Posture Analysis, Database
- Key contributions:
  - Implemented the camera monitoring flow triggered by the monitor start action.
  - Built posture analysis logic used during live detection sessions.
  - Built the primary database schema foundation and core DB setup.
  - Contributed to database implementation with Sahand.
- Proof:
  - PRs: https://github.com/OmidRahmanian/Hackathon/pulls?q=is%3Apr+author%3AOmidRahmanian
  - Commits: https://github.com/OmidRahmanian/Hackathon/commits/main/?author=OmidRahmanian
