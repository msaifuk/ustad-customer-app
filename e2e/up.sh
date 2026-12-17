# Fresh database + local server on :5099 + the browser build of the customer app on :8099
export PGPASSWORD=postgres
PG=/usr/lib/postgresql/16/bin
pg_isready -h localhost -p 5544 -q || { su postgres -c "$PG/pg_ctl -D /tmp/pgdata -o '-p 5544 -k /tmp' -l /tmp/pg.log start" >/dev/null; sleep 3; }
pkill -f "node index.js" 2>/dev/null; pkill -f "spa.py" 2>/dev/null; sleep 1
psql -h localhost -p 5544 -U postgres -qc "DROP DATABASE IF EXISTS ustad_ui WITH (FORCE)" -c "CREATE DATABASE ustad_ui" 2>/dev/null
psql -h localhost -p 5544 -U postgres -d ustad_ui -q -f /home/claude/work/backend/config/schema.sql >/dev/null
cd /home/claude/work/backend && TZ=UTC DB_HOST=localhost DB_PORT=5544 DB_NAME=ustad_ui DB_USER=postgres DB_PASSWORD=postgres \
  JWT_SECRET=ui-secret-that-is-long-enough-for-tests ADMIN_EMAIL=a@b.c ADMIN_PASSWORD=pw PORT=5099 JOB_SWEEP_SECONDS=0 \
  REQUIRE_BOOKING_LOCATION=true nohup node index.js > /tmp/ui-server.log 2>&1 &
for d in ${WEB_DIRS:-/tmp/web-c:8099}; do dir=${d%%:*}; port=${d##*:}; nohup python3 /home/claude/work/e2e/spa.py $dir $port > /tmp/spa-$port.log 2>&1 & done
for i in $(seq 1 30); do curl -s -o /dev/null localhost:5099/api/health && break; sleep 1; done
curl -s -o /dev/null -w "server %{http_code}\n" localhost:5099/api/health
