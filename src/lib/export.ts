"use client";

import TurndownService from "turndown";

function safeFilename(title: string) {
  return (title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "document").slice(0, 100);
}

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function htmlToMarkdown(html: string): string {
  const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "_" });
  td.addRule("strike", { filter: ["s", "del"], replacement: (c) => `~~${c}~~` });
  td.keep(["u"]); // Markdown has no underline; keep it as inline HTML.
  return td.turndown(html);
}

export function exportMarkdown(title: string, html: string) {
  download(`${safeFilename(title)}.md`, `# ${title}\n\n${htmlToMarkdown(html)}\n`, "text/markdown;charset=utf-8");
}
