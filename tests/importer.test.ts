import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/errors";
import { convertFile, textToHtml, titleFromFilename } from "@/lib/importer";
import { buildDocx } from "./docx-fixture";

const buf = (s: string) => Buffer.from(s, "utf8");

async function expectStatus(p: Promise<unknown>, status: number) {
  const err = await p.then(() => null, (e) => e);
  expect(err).toBeInstanceOf(HttpError);
  expect((err as HttpError).status).toBe(status);
}

describe("file import", () => {
  it("turns plain text into paragraphs and escapes HTML", () => {
    expect(textToHtml("Hello <b>world</b>\nline two\n\nSecond para")).toBe(
      "<p>Hello &lt;b&gt;world&lt;/b&gt;<br />line two</p><p>Second para</p>".replace("<br />", "<br>"),
    );
  });

  it("converts Markdown to sanitized rich text", async () => {
    const md = "# Title\n\nSome **bold** and _italic_.\n\n- one\n- two\n\n<script>alert(1)</script>";
    const { title, html } = await convertFile("meeting_notes.md", buf(md));
    expect(title).toBe("meeting notes");
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toMatch(/<ul>\s*<li>one<\/li>/);
    expect(html).not.toContain("script");
  });

  it("converts a .docx file, keeping headings and inline formatting", async () => {
    const { html } = await convertFile("brief.docx", await buildDocx());
    expect(html).toContain("<h1>Project Brief</h1>");
    expect(html).toContain("<strong>Bold text</strong>");
    expect(html).toContain("<u>Underlined</u>");
  });

  it("rejects unsupported, empty, oversized and disguised files", async () => {
    await expectStatus(convertFile("photo.png", buf("x")), 415);
    await expectStatus(convertFile("empty.txt", Buffer.alloc(0)), 400);
    await expectStatus(convertFile("big.txt", Buffer.alloc(4 * 1024 * 1024 + 1, 97)), 413);
    await expectStatus(convertFile("fake.docx", buf("not a zip")), 400);
  });

  it("derives a readable title from the filename", () => {
    expect(titleFromFilename("Q3-roadmap_final.v2.docx")).toBe("Q3 roadmap final.v2");
    expect(titleFromFilename(".txt")).toBe("Imported document");
  });
});
