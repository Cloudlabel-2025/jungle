import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function academyCertificatePdf(certificate) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const page = pdf.addPage([842, 595]),
    regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fallback = await Promise.all(
    ["latin", "devanagari"].map(async (script) => {
      const bytes = await readFile(
        join(
          process.cwd(),
          `node_modules/@fontsource/rajdhani/files/rajdhani-${script}-400-normal.woff`,
        ),
      );
      return {
        parsed: fontkit.create(bytes),
        font: await pdf.embedFont(bytes, { subset: true }),
      };
    }),
  );
  const ink = rgb(0.08, 0.19, 0.14),
    green = rgb(0.13, 0.3, 0.21),
    muted = rgb(0.32, 0.4, 0.35),
    gold = rgb(0.65, 0.52, 0.26);
  function runs(value, strong) {
    const out = [];
    for (const char of String(value).replace(/[\u0000-\u001f]/g, " ")) {
      const primary = strong ? bold : regular;
      const font = primary.getCharacterSet().includes(char.codePointAt(0))
        ? primary
        : fallback.find((f) =>
            f.parsed.hasGlyphForCodePoint(char.codePointAt(0)),
          )?.font;
      if (!font)
        throw Object.assign(
          Error(
            "The recipient name needs an additional certificate font. Contact CC.",
          ),
          { status: 400 },
        );
      if (out.at(-1)?.font === font) out.at(-1).text += char;
      else out.push({ font, text: char });
    }
    return out;
  }
  const width = (value, size, strong = false) =>
    runs(value, strong).reduce(
      (sum, r) => sum + r.font.widthOfTextAtSize(r.text, size),
      0,
    );
  function draw(value, y, size = 12, color = ink, strong = false) {
    let x = (842 - width(value, size, strong)) / 2;
    for (const r of runs(value, strong)) {
      page.drawText(r.text, { x, y, size, font: r.font, color });
      x += r.font.widthOfTextAtSize(r.text, size);
    }
  }
  function fit(value, y, size, color = ink, strong = false) {
    while (size > 9 && width(value, size, strong) > 710) size--;
    draw(value, y, size, color, strong);
  }
  page.drawRectangle({
    x: 0,
    y: 0,
    width: 842,
    height: 595,
    color: rgb(0.97, 0.97, 0.93),
  });
  page.drawRectangle({
    x: 22,
    y: 22,
    width: 798,
    height: 551,
    borderWidth: 1.2,
    borderColor: green,
  });
  page.drawRectangle({
    x: 31,
    y: 31,
    width: 780,
    height: 533,
    borderWidth: 0.5,
    borderColor: gold,
  });
  draw("VOYAGE OF WILDERNESS", 525, 12, green, true);
  fit(certificate.issuer, 499, 13, muted);
  draw("CERTIFICATE OF COMPLETION", 446, 24, green, true);
  draw("FULL-STACK DEVELOPMENT", 411, 20, ink, true);
  draw("Awarded to", 363, 12, muted);
  fit(certificate.recipient, 320, 34, green, true);
  draw("for completing the assessed full-stack learning journey", 286, 13);
  draw(
    "and delivering an individually assessed feature in a deployed team project.",
    263,
    12,
  );
  draw("HTML / CSS / Bootstrap / JavaScript / React", 223, 12, green, true);
  draw(
    "Node.js / Express.js / MongoDB / Git / Testing / Deployment",
    202,
    12,
    green,
    true,
  );
  page.drawLine({
    start: { x: 76, y: 173 },
    end: { x: 766, y: 173 },
    thickness: 0.6,
    color: gold,
  });
  draw(
    `Issued ${new Date(certificate.issuedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", year: "numeric", month: "long", day: "numeric" })} / CC publication after individual staff assessment`,
    146,
    10,
    muted,
  );
  fit(`Verification ID: ${certificate._id}`, 121, 10, muted);
  draw(`Curriculum: ${certificate.curriculumVersion}`, 101, 9, muted);
  draw(
    "Programme completion certificate issued by the named institution; no external accreditation is claimed.",
    66,
    9,
    muted,
  );
  pdf.setTitle("Full-Stack Development - Certificate of Completion");
  pdf.setAuthor(certificate.issuer);
  return pdf.save();
}
