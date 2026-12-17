# Automated screen tests (both apps)

The real customer and worker apps are built for a browser and driven like a user
(sign up, book, chat, rate, custom job offers; worker sign-up, ID photos, online,
accept -> complete, Mera kaam), against a private test server and database.
Nothing touches the live server.

Pieces:
- `shims/` + `metro.config.js`: in the browser test build only, maps become grey
  boxes and pop-ups become browser dialogs. Phone builds are unaffected.
- `app/utils/api.js`: only the browser build may use EXPO_PUBLIC_API_URL; phones always
  use the live server.
- `up.sh`: fresh test database + local server (:5099) + the two web builds (:8099, :8098).
- `customer_e2e.py`, `worker_e2e.py`: the tests (Python + Playwright).
- `run_all.sh`: builds what is missing and runs both.

Paths in up.sh/run_all.sh point at Claude's workspace (backend at /home/claude/work/backend,
apps at /home/claude/eas/...); adjust them to run elsewhere.
Last run 17 Dec 2026: customer 36/36, worker 19/19, three runs in a row.
