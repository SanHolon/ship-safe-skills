#!/usr/bin/env bash
# CORS repro for an API route, as seen from browsers and hybrid-app webviews.
#   scripts/cors-check.sh <url> [origin ...]
#   scripts/cors-check.sh https://api.example.com/api/items
#   scripts/cors-check.sh https://api.example.com/api/items capacitor://localhost https://evil.example
# Default origins: the common Capacitor webview origins. For each origin it sends the OPTIONS preflight and
# a real GET, and prints status plus the CORS response headers. Exit 1 if an allowed-looking origin gets no
# Access-Control-Allow-Origin, or if https://evil.example is reflected.
set -u
url="${1:?usage: cors-check.sh <url> [origin ...]}"
shift
method="${METHOD:-POST}"
origins=("$@")
[ ${#origins[@]} -eq 0 ] && origins=("capacitor://localhost" "http://localhost" "https://localhost" "https://evil.example")
status=0

for origin in "${origins[@]}"; do
  echo "== Origin: $origin"
  pre=$(curl -sS -o /dev/null -D - -X OPTIONS "$url" \
    -H "Origin: $origin" \
    -H "Access-Control-Request-Method: $method" \
    -H "Access-Control-Request-Headers: authorization,content-type" 2>&1)
  echo "-- preflight ($method)"
  echo "$pre" | grep -iE '^HTTP/|^access-control-' | tr -d '\r'
  real=$(curl -sS -o /dev/null -D - "$url" -H "Origin: $origin" 2>&1)
  echo "-- GET"
  echo "$real" | grep -iE '^HTTP/|^access-control-|^vary' | tr -d '\r'
  acao=$(echo "$real$pre" | grep -i '^access-control-allow-origin:' | head -1 | cut -d' ' -f2- | tr -d '\r')
  if [ "$origin" = "https://evil.example" ]; then
    if [ "$acao" = "$origin" ] || [ "$acao" = "*" ]; then echo "!! foreign origin allowed: $acao"; status=1; fi
  elif [ -z "$acao" ]; then
    echo "!! no Access-Control-Allow-Origin for $origin"; status=1
  fi
  echo
done
exit $status
