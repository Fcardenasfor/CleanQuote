#!/usr/bin/env bash
# Re-run every self-checking knowledge example. Needs Node 22+, Python 3 with PyYAML, and Playwright for the e2e example.
set -u
cd "$(dirname "$0")"
fail=0
run() {   # console.assert only prints, so also fail on "Assertion failed" in the output
  echo "== $*"; out=$("$@" 2>&1); rc=$?; echo "$out"
  if [ $rc -ne 0 ] || grep -q "Assertion failed" <<<"$out"; then echo "FAILED: $*"; fail=1; fi
}
run python3 meta-agent/examples/validate_frontmatter.py ..
for f in software-architect/examples/error-shape.mjs nominatim-integration-expert/examples/*.mjs \
         mobile-pwa-expert/examples/check-manifest.mjs security-expert/examples/*.mjs \
         agent-console-engineer/examples/*.mjs netlify-engineer/examples/geocode-function.mjs \
         ui-designer-apple-liquid-glass/examples/contrast-check.mjs qa-engineer/examples/estimator-e2e.mjs; do
  run node "$f"
done
run node --check mobile-pwa-expert/examples/sw.js
run node --check mobile-pwa-expert/examples/install-prompt.js
(cd pricing-domain-expert/examples && run node --test estimate.test.mjs)
(cd supabase-auth-engineer/examples && { [ -d node_modules ] || npm ci --silent; } \
  && run node rls-test.mjs && run node verify-token.mjs && run node auth-client.mjs) || fail=1
exit $fail
