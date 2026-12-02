#!/usr/bin/env bash
# End-to-end HTTP smoke test against a running server (run from the repo root).
# Usage: BASE=http://localhost:3000 bash scripts/e2e/api-smoke.sh
B=${BASE:-http://localhost:3000}
D=$(mktemp -d)
A="$D/alice.jar"; BJ="$D/bob.jar"; C="$D/carol.jar"
code() { curl -s -o "$D/last.json" -w "%{http_code}" "$@"; }
check() { if [ "$2" = "$3" ]; then echo "PASS  $1 ($2)"; else echo "FAIL  $1 (got $2, want $3) $(cat $D/last.json)"; fi; }

check "unauthenticated list -> 401" "$(code $B/api/documents)" 401
check "bad password -> 401" "$(code -X POST -H 'Content-Type: application/json' -d '{"email":"alice@ajaia.dev","password":"nope"}' $B/api/auth/login)" 401
check "invalid email -> 400" "$(code -X POST -H 'Content-Type: application/json' -d '{"email":"x","password":"y"}' $B/api/auth/login)" 400
check "login alice" "$(code -c $A -X POST -H 'Content-Type: application/json' -d '{"email":"alice@ajaia.dev","password":"demo1234"}' $B/api/auth/login)" 200
check "login bob"   "$(code -c $BJ -X POST -H 'Content-Type: application/json' -d '{"email":"bob@ajaia.dev","password":"demo1234"}' $B/api/auth/login)" 200
check "login carol" "$(code -c $C -X POST -H 'Content-Type: application/json' -d '{"email":"carol@ajaia.dev","password":"demo1234"}' $B/api/auth/login)" 200

check "create doc" "$(code -b $A -X POST -H 'Content-Type: application/json' -d '{"title":"Smoke Test Doc"}' $B/api/documents)" 201
ID=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1])).document.id)' "$D/last.json")
check "save content" "$(code -b $A -X PATCH -H 'Content-Type: application/json' -d '{"content":"<h1>Hello</h1><p><strong>bold</strong><script>x</script></p>","baseVersion":1}' $B/api/documents/$ID)" 200
grep -q "script" "$D/last.json" && echo "FAIL  sanitize" || echo "PASS  script stripped on save"
check "stale save -> 409" "$(code -b $A -X PATCH -H 'Content-Type: application/json' -d '{"content":"<p>old</p>","baseVersion":1}' $B/api/documents/$ID)" 409
check "empty title -> 400" "$(code -b $A -X PATCH -H 'Content-Type: application/json' -d '{"title":"   "}' $B/api/documents/$ID)" 400
check "rename" "$(code -b $A -X PATCH -H 'Content-Type: application/json' -d '{"title":"Renamed Doc"}' $B/api/documents/$ID)" 200
check "bob cannot see unshared doc -> 404" "$(code -b $BJ $B/api/documents/$ID)" 404
check "share with bob (editor)" "$(code -b $A -X POST -H 'Content-Type: application/json' -d '{"email":"bob@ajaia.dev","role":"editor"}' $B/api/documents/$ID/shares)" 200
check "share with carol (viewer)" "$(code -b $A -X POST -H 'Content-Type: application/json' -d '{"email":"carol@ajaia.dev","role":"viewer"}' $B/api/documents/$ID/shares)" 200
check "share with unknown -> 400" "$(code -b $A -X POST -H 'Content-Type: application/json' -d '{"email":"zed@ajaia.dev","role":"viewer"}' $B/api/documents/$ID/shares)" 400
code -b $BJ $B/api/documents >/dev/null; node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1]));console.log(d.shared.length===1&&d.owned.length===0?"PASS  bob sees doc under shared":"FAIL  bob lists "+JSON.stringify(d))' "$D/last.json"
check "bob reopens with formatting" "$(code -b $BJ $B/api/documents/$ID)" 200
grep -q "<strong>bold</strong>" "$D/last.json" && echo "PASS  formatting preserved" || echo "FAIL  formatting"
check "bob edits (v2)" "$(code -b $BJ -X PATCH -H 'Content-Type: application/json' -d '{"content":"<p>bob was here</p>","baseVersion":2}' $B/api/documents/$ID)" 200
check "carol (viewer) edit -> 403" "$(code -b $C -X PATCH -H 'Content-Type: application/json' -d '{"title":"hack"}' $B/api/documents/$ID)" 403
check "bob cannot share -> 403" "$(code -b $BJ -X POST -H 'Content-Type: application/json' -d '{"email":"carol@ajaia.dev","role":"editor"}' $B/api/documents/$ID/shares)" 403
check "bob cannot delete -> 403" "$(code -b $BJ -X DELETE $B/api/documents/$ID)" 403
check "import docx" "$(code -b $A -F "file=@samples/project-brief.docx" $B/api/documents/import)" 201
grep -q "<h1>Project Brief" "$D/last.json" && echo "PASS  docx heading imported" || echo "FAIL  docx content"
check "import md" "$(code -b $A -F "file=@samples/meeting-notes.md" $B/api/documents/import)" 201
check "convert txt" "$(code -b $A -F "file=@samples/plain-notes.txt" $B/api/import/convert)" 200
printf 'x' > "$D/bad.png"
check "unsupported type -> 415" "$(code -b $A -F "file=@$D/bad.png" $B/api/documents/import)" 415
check "remove carol" "$(code -b $A -X DELETE $B/api/documents/$ID/shares/user_carol)" 204
check "carol lost access -> 404" "$(code -b $C $B/api/documents/$ID)" 404
check "pages: /login" "$(code $B/login)" 200
check "pages: /documents (alice)" "$(code -b $A $B/documents)" 200
check "pages: editor (bob)" "$(code -b $BJ $B/documents/$ID)" 200
check "pages: editor (carol, no access)" "$(code -b $C $B/documents/$ID)" 404
check "delete doc (owner)" "$(code -b $A -X DELETE $B/api/documents/$ID)" 204
check "logout" "$(code -b $A -c $A -X POST $B/api/auth/logout)" 200
check "after logout -> 401" "$(code -b $A $B/api/documents)" 401
