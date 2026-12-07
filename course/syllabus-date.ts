// Dates the syllabus by the last change to what actually appears in the PDF.
// Before each build:        writes course/_syllabus-date.yml
// With --save (on GitHub):  also stores a dated copy of a changed syllabus.
const record = "course/syllabus_pdfs/latest.json";
const built = "_site/course/syllabus.pdf";
const logos = ["course/images/CornellUniversity.png", "images/B&BLogo.png"];

// Drop website-only blocks and phrases, so editing them does not count.
function pdfText(text: string): string {
  const kept: string[] = [];
  let depth = 0;
  for (const line of text.split(/\r?\n/)) {
    if (depth === 0 && /^:::+\s*\{\.content-visible when-format="html"\}/.test(line)) depth = 1;
    else if (depth > 0) {
      if (/^:::+\s*\S/.test(line)) depth++;
      else if (/^:::+\s*$/.test(line)) depth--;
    } else if (line.trim()) kept.push(line.trimEnd());
  }
  return kept.join("\n").replace(
    /\[(?:[^\[\]]|\[[^\]]*\](?:\([^)]*\))?)*\]\{\.content-visible when-format="html"\}/g,
    "",
  );
}

// The master file and everything it pulls into the PDF.
const parts: string[] = [];
async function collect(file: string) {
  const text = pdfText(await Deno.readTextFile(file));
  parts.push(text);
  for (const [, path] of text.matchAll(/\{\{< include (\S+) >\}\}/g)) {
    await collect(path.startsWith("/") ? path.slice(1) : `course/${path}`);
  }
}
await collect("course/course-syllabus.qmd");
for (const logo of logos) parts.push((await Deno.readFile(logo)).join(","));

const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("\n")));
const fingerprint = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");

let last: { date: string; fingerprint: string } | undefined;
try {
  last = JSON.parse(await Deno.readTextFile(record));
} catch (error) {
  if (!(error instanceof Deno.errors.NotFound)) throw error;
}
const changed = last?.fingerprint !== fingerprint;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const date = changed ? today : last!.date;
await Deno.writeTextFile("course/_syllabus-date.yml", `date: "${date}"\n`);

if (Deno.args.includes("--save")) {
  if (!changed) console.log("Syllabus unchanged, no new copy.");
  else {
    const [year, month, day] = date.split("-");
    const copy = `course/syllabus_pdfs/syllabus v${month}${day}${year}.pdf`;
    await Deno.copyFile(built, copy);
    await Deno.writeTextFile(record, JSON.stringify({ date, fingerprint }, null, 2) + "\n");
    console.log(`Saved ${copy}`);
  }
}
