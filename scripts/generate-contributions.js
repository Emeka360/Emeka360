#!/usr/bin/env node
/**
 * Generates assets/contributions.svg from public GitHub contribution data.
 *
 * Usage:
 *   node scripts/generate-contributions.js
 *
 * The chart covers the rolling last 12 months for the username below.
 * No token is required. Re-run it whenever you want to refresh the calendar.
 */

const fs = require("node:fs");
const path = require("node:path");

const USERNAME = "Emeka360";
const API_URL = `https://github-contributions-api.jogruber.de/v4/${USERNAME}?y=last`;
const OUTPUT = path.join(__dirname, "..", "assets", "contributions.svg");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COLORS = ["#161B22", "#0E7490", "#0891B2", "#22D3EE", "#A5F3FC"];

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function main() {
  const response = await fetch(API_URL, {
    headers: { "User-Agent": `${USERNAME}-profile-contribution-chart` },
  });

  if (!response.ok) {
    throw new Error(`Contribution API returned ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const days = data.contributions;

  if (!Array.isArray(days) || days.length === 0) {
    throw new Error("Contribution API returned no contribution days.");
  }

  days.sort((a, b) => a.date.localeCompare(b.date));

  const first = new Date(`${days[0].date}T00:00:00Z`);
  const last = new Date(`${days[days.length - 1].date}T00:00:00Z`);
  const leading = first.getUTCDay();
  const padded = [...Array(leading).fill(null), ...days];
  const weeks = Math.ceil(padded.length / 7);

  const cell = 9;
  const gap = 2;
  const step = cell + gap;
  const left = 42;
  const top = 44;
  const right = 14;
  const bottom = 30;
  const width = left + weeks * step + right;
  const height = top + 7 * step + bottom;

  const cells = padded
    .map((day, index) => {
      if (!day) return "";
      const week = Math.floor(index / 7);
      const row = index % 7;
      const x = left + week * step;
      const y = top + row * step;
      const level = Math.max(0, Math.min(4, Number(day.level) || 0));
      const color = COLORS[level];
      return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${color}"><title>${escapeXml(day.date)}: ${day.count} contribution${day.count === 1 ? "" : "s"}</title></rect>`;
    })
    .join("\n    ");

  const monthLabels = [];
  let previousMonth = -1;
  let lastLabelWeek = -99;

  days.forEach((day, index) => {
    const date = new Date(`${day.date}T00:00:00Z`);
    const month = date.getUTCMonth();
    const week = Math.floor((leading + index) / 7);

    if ((month !== previousMonth && date.getUTCDate() <= 7) || index === 0) {
      if (week - lastLabelWeek >= 3) {
        monthLabels.push(
          `<text x="${left + week * step}" y="38" fill="#64748B" font-size="9" font-weight="500">${MONTHS[month]}</text>`
        );
        lastLabelWeek = week;
      }
      previousMonth = month;
    }
  });

  const dayLabels = [
    { row: 1, label: "Mon" },
    { row: 3, label: "Wed" },
    { row: 5, label: "Fri" },
  ]
    .map(
      ({ row, label }) =>
        `<text x="${left - 8}" y="${top + row * step + 7}" fill="#475569" font-size="8" text-anchor="end">${label}</text>`
    )
    .join("\n    ");

  const legendSquares = COLORS.map(
    (color, index) =>
      `<rect x="${50 + index * 12}" y="${height - 18}" width="9" height="9" rx="2" fill="${color}"/>`
  ).join("\n    ");

  const total = Number(data.total?.lastYear ?? days.reduce((sum, day) => sum + day.count, 0));

  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="contribTitle contribDesc">
  <title id="contribTitle">GitHub contribution activity for ${USERNAME}</title>
  <desc id="contribDesc">${total} contributions from ${days[0].date} to ${days[days.length - 1].date}.</desc>

  <rect width="${width}" height="${height}" rx="16" fill="#0B1120"/>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="15.5" stroke="#1F2937"/>

  <text x="20" y="20" fill="#475569" font-family="'Segoe UI', 'Inter', 'Helvetica Neue', Arial, sans-serif" font-size="9" font-weight="600" letter-spacing="2">CONTRIBUTION ACTIVITY · 12 MONTHS</text>
  <text x="${width - 20}" y="20" fill="#94A3B8" font-family="'Segoe UI', 'Inter', 'Helvetica Neue', Arial, sans-serif" font-size="9" font-weight="500" text-anchor="end">${total} CONTRIBUTIONS</text>

  <g font-family="'Segoe UI', 'Inter', 'Helvetica Neue', Arial, sans-serif">
    ${monthLabels.join("\n    ")}
    ${dayLabels}
  </g>

  <g>
    ${cells}
  </g>

  <g font-family="'Segoe UI', 'Inter', 'Helvetica Neue', Arial, sans-serif">
    <text x="20" y="${height - 11}" fill="#475569" font-size="8">Less</text>
    ${legendSquares}
    <text x="${58 + COLORS.length * 12}" y="${height - 11}" fill="#475569" font-size="8">More</text>
  </g>
</svg>
`;

  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, svg);
  console.log(`Wrote ${path.relative(process.cwd(), OUTPUT)} (${total} contributions, ${weeks} weeks)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
