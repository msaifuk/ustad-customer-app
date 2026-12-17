# Screen tests for both apps. Builds the browser versions first if needed.
set -e
E=/home/claude/eas
[ -d /tmp/web-c ] || (cd $E/customer-app && EXPO_PUBLIC_API_URL=http://localhost:5099/api npx expo export --platform web --output-dir /tmp/web-c --clear >/dev/null)
[ -d /tmp/web-w ] || (cd $E/worker-app && EXPO_PUBLIC_API_URL=http://localhost:5099/api npx expo export --platform web --output-dir /tmp/web-w --clear >/dev/null)
cd /home/claude/work/e2e
WEB_DIRS="/tmp/web-c:8099 /tmp/web-w:8098" bash up.sh >/dev/null 2>&1
python3 customer_e2e.py | grep -E "FAIL|passed$" || true
WEB_DIRS="/tmp/web-c:8099 /tmp/web-w:8098" bash up.sh >/dev/null 2>&1
python3 worker_e2e.py | grep -E "FAIL|passed$" || true
