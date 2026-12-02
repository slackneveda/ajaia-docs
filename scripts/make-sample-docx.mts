// Regenerates samples/project-brief.docx (used in the demo walkthrough).
// Run: node --experimental-strip-types scripts/make-sample-docx.mts
import { writeFileSync } from "node:fs";
import { buildDocxFromBody, para } from "../tests/docx-fixture.ts";

const run = (text: string, rPr = "") =>
  `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const mixed = (...runs: string[]) => `<w:p>${runs.join("")}</w:p>`;

const body =
  para("Project Brief: Shared Docs Pilot", { style: "Heading1" }) +
  mixed(
    run("This brief was written in Microsoft Word and imported into Ajaia Docs. It keeps "),
    run("bold", "<w:b/>"),
    run(", "),
    run("italic", "<w:i/>"),
    run(" and "),
    run("underlined", '<w:u w:val="single"/>'),
    run(" text, plus headings."),
  ) +
  para("Goals", { style: "Heading2" }) +
  para("Give teams one focused place to draft, review and share documents.") +
  para("Reduce attachment ping-pong and version confusion.") +
  para("Success metrics", { style: "Heading2" }) +
  mixed(run("Target: ", "<w:b/>"), run("80% of pilot team drafts created in Ajaia Docs within four weeks."));

writeFileSync(new URL("../samples/project-brief.docx", import.meta.url), buildDocxFromBody(body));
console.log("Wrote samples/project-brief.docx");
