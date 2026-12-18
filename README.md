# EcoSync – Waste Management System

IT 109 Final Project. EcoSync helps a city or municipality manage waste at the barangay level. Residents report illegal dumping and log waste segregation, collectors follow and update their collection routes, and administrators review reports, plan schedules and cleanup drives, and watch the numbers on an analytics dashboard.

| Team member | Responsibility |
|---|---|
| **Jundy Tautjo** | Core system, login and security, user and barangay management (government side), analytics dashboard |
| **Ivan Revilla** | Resident side, illegal dumping reports, waste segregation logs, maps, frontend–backend integration |
| **Hector** | Collection scheduling and tracking, community cleanup events, notifications, collector interface |

---

## 1. What is inside

```
EcoSync_Final_Complete/
├── START_ECOSYNC.bat        Double-click to start on Windows
├── README.md                This guide
├── backend/                 Node.js + Express API and the web pages (public/)
│   ├── .env.example         Settings template (copy to .env)
│   ├── app.js, server.js    Application and server start-up
│   ├── config/ controllers/ middleware/ routes/ services/ utils/
│   ├── public/              HTML, CSS and JavaScript for the browser
│   ├── scripts/             Database setup, seed, admin creation, checks
│   └── tests/               Automated tests (run on a separate test database)
├── database/
│   ├── schema.sql           Full database structure (safe to run again)
│   ├── migrations/          Step-by-step upgrades 001 to 006
│   ├── seed.sql             Fictional demo data (separate, optional)
│   └── reset_demo_data.sql  OPTIONAL and DESTRUCTIVE: removes demo rows only
├── postman/                 Postman collection + environment (93 requests)
├── docs/                    ERD, architecture, API, security, tests, reports
└── presentation/            Slides, script, demo guide, Q&A reviewer, screenshots
```

## 2. Technology

| Layer | Tools |
|---|---|
| Frontend | HTML, CSS, JavaScript (no framework), Leaflet + OpenStreetMap, Chart.js |
| Backend | Node.js 20 or newer, Express 5 |
| Database | PostgreSQL (managed with pgAdmin 4) |
| Security | JWT login tokens, bcrypt password hashing, express-validator, Helmet, rate limiting |
| E-mail | Nodemailer (Gmail or any SMTP), off by default |
| Testing | Node's built-in test runner, Postman / Newman |

## 3. Install on Windows (first time)

You need:

1. **Node.js LTS** (version 20 or newer) from <https://nodejs.org>. Keep the default options.
2. **PostgreSQL** with **pgAdmin 4** from <https://www.postgresql.org/download/windows/>. Remember the password you set for the `postgres` user.
3. **Visual Studio Code** from <https://code.visualstudio.com>.

Then:

1. Unzip `EcoSync_Final_Complete.zip` to a simple folder, for example `C:\EcoSync`.
2. Open the folder in VS Code (**File → Open Folder**).
3. Open a terminal (**Terminal → New Terminal**) and go to the backend:
   ```
   cd backend
   npm install
   ```
4. Copy the settings template:
   ```
   copy .env.example .env
   ```
5. Open `backend/.env` and fill in at least:
   - `DB_PASSWORD` – your PostgreSQL password
   - `JWT_SECRET` – a long random text. Generate one with
     `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## 4. Database setup

### Option A – one command (recommended)

```
npm run db:setup -- --seed
```

This creates the `ecosync` database if it does not exist, applies every migration in order, and loads the demo data. Running it again is safe: nothing is deleted, and the seed is skipped when the demo admin already exists.

Without demo data: `npm run db:setup`. To add your own real administrator: put `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env` and run `npm run create-admin`.

### Option B – pgAdmin 4 by hand

1. In pgAdmin, right-click **Databases → Create → Database…**, name it `ecosync`, click **Save**.
2. Right-click the new `ecosync` database → **Query Tool**.
3. Open `database/schema.sql` (folder icon), press **F5** to run it.
4. Optional: open `database/seed.sql` and press **F5** for demo data.
5. To look at data: expand **Schemas → public → Tables**, right-click a table → **View/Edit Data → All Rows**.

### Upgrading an older EcoSync database

If you already have the original `ecosync` database from the first version, run `npm run db:setup`. It applies migrations `002` to `006` on top of your existing data and records them in the `schema_migrations` table. Existing rows are kept.

### Removing demo data (optional, destructive)

`npm run db:reset-demo -- --yes` deletes only rows that belong to the fictional `@ecosync.demo` accounts and `(Demo)` barangays. It asks for `--yes` on purpose. Real data you entered under other accounts is kept, but back up first.

## 5. Run the system

- **Easiest:** double-click `START_ECOSYNC.bat`. It checks Node.js, creates `.env` if missing, installs packages the first time, checks the database and opens <http://localhost:3000>.
- **From VS Code:** in the `backend` folder run `npm start` (or `npm run dev` to restart automatically while editing). Then open <http://localhost:3000>.
- **Diagnose problems:** `npm run check` prints OK / FAIL for Node, `.env`, packages, the database connection, tables and the admin account.

## 6. Demo accounts (fictional, from `seed.sql`)

All demo accounts use the password **`EcoSync@2026`**. Change or remove them before any real use.

| Role | E-mail | Name |
|---|---|---|
| Administrator | `admin@ecosync.demo` | Demo Administrator |
| Collector | `collector@ecosync.demo` | Rico Santos |
| Collector | `collector2@ecosync.demo` | Lito Ramos |
| Resident | `resident@ecosync.demo` | Maria Dela Cruz |
| Resident | `resident2@ecosync.demo` | Jose Reyes |
| Resident | `resident3@ecosync.demo`, `resident4@ecosync.demo` | Ana Lim, Paolo Garcia |
| Deactivated (login is refused) | `inactive@ecosync.demo` | Inactive Sample |

The login page also has one-click demo buttons.

## 7. Main features

**Residents:** register and log in; report illegal dumping with a photo and a map pin (GPS, address search or manual pin); edit or delete a report while it is still pending; follow each report's status history; log daily waste segregation with weights and compliance; see their barangay's collection schedule and today's collection status; join or cancel cleanup events; receive in-app notifications.

**Collectors:** see their own routes and today's collections; mark each one ongoing and then collected (timestamps recorded); view dumping reports in their assigned barangays; record area segregation checks.

**Administrators:** analytics dashboard with filters (barangay and date range) and a hotspot map; review dumping reports and move them through a controlled workflow; manage users (search, filter, paginate, activate or deactivate) and barangays; plan collection schedules and generate daily tracking records; organise cleanup events with capacity limits, reminders and attendance; send announcements; view the notification delivery log.

## 8. Maps, addresses and e-mail

- **Maps** use Leaflet with OpenStreetMap tiles. The browser needs internet to show map tiles. Pins and markers still work offline, but the background is blank.
- **Address search** goes through the backend (`/api/geo/...`) to OpenStreetMap Nominatim when `GEOCODER=nominatim`. The backend limits it to one request per second and caches results, following Nominatim's usage policy. Use `GEOCODER=mock` for offline practice or `disabled` to hide the search.
- **E-mail** is off by default (`EMAIL_TRANSPORT=disabled`): notifications appear in the app and e-mails are logged as *skipped*. To send real e-mail with Gmail, turn on 2-Step Verification, create an **App Password**, and set `EMAIL_TRANSPORT=gmail`, `EMAIL_USER` and `EMAIL_APP_PASSWORD`. If sending fails, the action still succeeds and the failure is logged.
- **SMS** is not implemented. Phone numbers are stored for a future SMS gateway.

## 9. Testing

**Automated tests** (122 tests, about 7 seconds):

```
cd backend
npm test
```

The tests create and wipe a separate database named **`ecosync_test`**. They refuse to run against any database whose name does not end in `_test`, so your real data is safe. Your PostgreSQL user needs permission to create databases (the default `postgres` user has it).

**Postman:**

1. Start the server and make sure the demo data is loaded.
2. In Postman, **Import** both files from the `postman/` folder.
3. Choose the **EcoSync Local** environment (top right).
4. Right-click the collection → **Run collection** → **Run**. Run the folders in order, because later requests use tokens and ids saved by earlier ones.

The collection cleans up the test records it creates. From the command line: `npx newman run postman/EcoSync.postman_collection.json -e postman/EcoSync.postman_environment.json`.

Results we recorded are in [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md).

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `password authentication failed for user "postgres"` | Check `DB_PASSWORD` in `backend/.env`. |
| `database "ecosync" does not exist` | Run `npm run db:setup`, or create it in pgAdmin. |
| `connect ECONNREFUSED 127.0.0.1:5432` | PostgreSQL is not running. Start it in **Services** (`postgresql-x64-…`). |
| `JWT_SECRET must be at least 32 characters` | Put a long random value in `.env` (see step 3.5). |
| `EADDRINUSE: address already in use :::3000` | Another program uses port 3000. Close it or set `PORT=3001`. |
| "Tables missing" warning when starting | Run `npm run db:setup`. |
| Map is grey | The computer has no internet access to OpenStreetMap tiles. |
| "Too many login attempts" | Wait 15 minutes, or restart the server during practice. |
| `npm install` fails on `bcrypt` | Use Node.js LTS 20 or 22; delete `node_modules` and run `npm install` again. |
| PowerShell blocks `npm` | Use **Command Prompt** in the VS Code terminal drop-down, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |

## 11. Security notes

- Never share or commit `backend/.env`. The ZIP contains only `.env.example`.
- Passwords are stored as bcrypt hashes. Login tokens expire (default 2 hours) and every request re-checks that the account still exists and is active.
- The original project contained hidden malicious code in `backend/init` and `backend/routes/analyticsRoutes.js`. It was removed. Read [docs/SECURITY_REPORT.md](docs/SECURITY_REPORT.md) section 1 for what to do on any computer that ran the old `npm run dev`.

## 12. Documentation

| File | Contents |
|---|---|
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | Every endpoint, roles, inputs and outputs |
| [docs/ERD.pdf](docs/ERD.pdf) | Database diagram |
| [docs/SYSTEM_ARCHITECTURE.pdf](docs/SYSTEM_ARCHITECTURE.pdf) | How the parts fit together |
| [docs/IMPLEMENTATION_REPORT.md](docs/IMPLEMENTATION_REPORT.md) | What was built and the requirement traceability matrix |
| [docs/FEATURE_CHECKLIST.md](docs/FEATURE_CHECKLIST.md) | Feature-by-feature status |
| [docs/SECURITY_REPORT.md](docs/SECURITY_REPORT.md) | Security audit and fixes |
| [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) | Recorded test results |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Changes from the original version |
| `presentation/` | Slides, script, live demo guide, defense Q&A reviewer |
