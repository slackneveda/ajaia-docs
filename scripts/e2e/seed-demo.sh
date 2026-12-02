#!/usr/bin/env bash
# Seeds realistic demo documents and shares (run from the repo root).
# Usage: bash scripts/e2e/seed-demo.sh http://localhost:3000   -> prints "<q1Id> <hiringPlanId>"
S=$(mktemp -d); B=${1:-http://localhost:3000}; mkdir -p $S/seed
login(){ curl -s -c "$S/seed/$1.jar" -X POST -H 'Content-Type: application/json' -d "{\"email\":\"$1@ajaia.dev\",\"password\":\"demo1234\"}" $B/api/auth/login >/dev/null; }
login alice; login bob; login carol
id(){ node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).document.id))'; }
mk(){ curl -s -b "$S/seed/$1.jar" -X POST -H 'Content-Type: application/json' -d "$2" $B/api/documents | id; }
share(){ curl -s -o /dev/null -b "$S/seed/$1.jar" -X POST -H 'Content-Type: application/json' -d "{\"email\":\"$3@ajaia.dev\",\"role\":\"$4\"}" $B/api/documents/$2/shares; }
R=$(mk bob '{"title":"Design Review Notes","content":"<h1>Design Review Notes</h1><p>Feedback on the new editor toolbar and sharing dialog.</p><ul><li><p>Toolbar grouping feels familiar</p></li><li><p>Role badges are clear</p></li></ul>"}')
H=$(mk carol '{"title":"Hiring Plan 2027","content":"<h1>Hiring Plan 2027</h1><p>Headcount requests by team. <strong>Confidential</strong>: view only.</p><h2>Engineering</h2><ul><li><p>2 full-stack engineers</p></li><li><p>1 product designer</p></li></ul>"}')
PB=$(curl -s -b "$S/seed/alice.jar" -F "file=@samples/project-brief.docx" $B/api/documents/import | id)
curl -s -o /dev/null -b "$S/seed/alice.jar" -X PATCH -H 'Content-Type: application/json' -d '{"title":"Project Brief (imported from Word)"}' $B/api/documents/$PB
Q1=$(mk alice '{"title":"Q1 Launch Plan","content":"<h1>Q1 Launch Plan</h1><p>We are launching <strong>Ajaia Docs</strong> to the internal design and product teams in <em>January</em>. This plan covers goals, owners and the <u>rollout timeline</u>.</p><h2>Goals</h2><ul><li><p>Move 80% of team drafts into Ajaia Docs</p></li><li><p>Cut attachment back-and-forth in half</p></li><li><p>Collect feedback from 20 pilot users</p></li></ul><h2>Rollout timeline</h2><ol><li><p>Week 1: pilot with the design team</p></li><li><p>Week 3: open to product and engineering</p></li><li><p>Week 6: company-wide announcement</p></li></ol><blockquote><p>Prioritize depth in a few important areas over shallow coverage everywhere.</p></blockquote>"}')
share alice $Q1 bob editor; share alice $Q1 carol viewer; share bob $R alice editor; share carol $H alice viewer
echo "$Q1 $H"
