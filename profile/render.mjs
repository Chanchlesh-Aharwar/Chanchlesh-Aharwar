import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPixelAvatarGrid } from "./lib/avatar.mjs";
import {
  renderAboutCard,
  renderFooterCard,
  renderGithubStatsCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderSocialCard,
  renderStreakCard,
  renderTechStackCard,
} from "./lib/cards.mjs";
import { buildSampleGithubData } from "./lib/sample-data.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_PATH = path.join(__dirname, "data", "github.json");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");

async function loadGithubData(config) {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && parsed.stats && parsed.calendar) {
      return { ...parsed, isSample: Boolean(parsed.isSample) };
    }
  } catch {
    // Fall back cleanly to clearly labeled sample data when github.json is absent
  }
  return buildSampleGithubData(config);
}

function pictureTag(name, alt, widthAttr) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${name}-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./profile/cards/${name}-light.svg" />
  <img src="./profile/cards/${name}-light.svg" alt="${alt}" width="${widthAttr}" />
</picture>`;
}

function buildReadme(config) {
  const widths = config.display.readmeWidths || { full: "100%", half: "49%", social: "23%" };
  const fullName = config.profile.fullName;
  const visibleSocials = (config.socialLinks || []).filter((s) => s.showInCard !== false);

  const projectRows = [];
  for (let i = 0; i < config.projects.length; i += 2) {
    const pair = config.projects.slice(i, i + 2);
    const pairHtml = pair
      .map(
        (p) =>
          `  <a href="${p.url}">\n    ${pictureTag(
            `project-${p.id}`,
            `${p.name} — ${p.description}`,
            widths.half
          ).replaceAll("\n", "\n    ")}\n  </a>`
      )
      .join("\n");
    projectRows.push(`<p align="center">\n${pairHtml}\n</p>`);
  }

  const socialHtml = visibleSocials
    .map(
      (s) =>
        `  <a href="${s.url}">\n    ${pictureTag(
          `social-${s.id}`,
          `${s.label}: ${s.handle}`,
          widths.social
        ).replaceAll("\n", "\n    ")}\n  </a>`
    )
    .join("\n");

  return `<p align="center">
  ${pictureTag("header", `${fullName} — Pixel-art Developer Portfolio Header`, widths.full).replaceAll("\n", "\n  ")}
</p>

<p align="center">
  ${pictureTag("about", `About ${fullName} — Git commit log and background`, widths.full).replaceAll("\n", "\n  ")}
</p>

<p align="center">
  ${pictureTag("tech-stack", `${fullName} — Tech Stack matrix`, widths.full).replaceAll("\n", "\n  ")}
</p>

<p align="center">
  ${pictureTag("github-stats", `${fullName} — GitHub Statistics`, widths.half).replaceAll("\n", "\n  ")}
  ${pictureTag("languages", `${fullName} — Programming Languages breakdown`, widths.half).replaceAll("\n", "\n  ")}
</p>

<p align="center">
  ${pictureTag("streak", `${fullName} — Full-year GitHub Contribution Streak`, widths.full).replaceAll("\n", "\n  ")}
</p>

<p align="center">
  ${pictureTag("projects-heading", `Featured Projects by ${fullName}`, widths.full).replaceAll("\n", "\n  ")}
</p>

${projectRows.join("\n\n")}

<p align="center">
${socialHtml}
</p>

<p align="center">
  ${pictureTag("footer", `git push origin ${config.profile.branchName || "main"} — Everything up-to-date`, widths.full).replaceAll("\n", "\n  ")}
</p>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
  const githubData = await loadGithubData(config);

  const avatarAbsPath = path.resolve(ROOT_DIR, config.profile.avatarPath);
  const avatarGrid = await buildPixelAvatarGrid(avatarAbsPath, {
    gridSize: config.display.avatarGridSize || 40,
    shadeCount: config.display.avatarShades || 7,
  });

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const themes = ["light", "dark"];
  const generated = [];

  for (const theme of themes) {
    const colors = config.colors[theme];

    const jobs = [
      ["header", renderHeaderCard({ config, avatarGrid, theme, colors })],
      ["about", renderAboutCard({ config, githubData, theme, colors })],
      ["tech-stack", renderTechStackCard({ config, theme, colors })],
      ["github-stats", renderGithubStatsCard({ config, githubData, theme, colors })],
      ["languages", renderLanguagesCard({ config, githubData, theme, colors })],
      ["streak", renderStreakCard({ config, githubData, theme, colors })],
      ["projects-heading", renderProjectsHeadingCard({ config, theme, colors })],
      ["footer", renderFooterCard({ config, theme, colors })],
    ];

    for (const project of config.projects) {
      jobs.push([
        `project-${project.id}`,
        renderProjectCard({ config, project, githubData, theme, colors }),
      ]);
    }

    for (const social of config.socialLinks.filter((s) => s.showInCard !== false)) {
      jobs.push([
        `social-${social.id}`,
        renderSocialCard({ config, social, theme, colors }),
      ]);
    }

    const results = await Promise.all(jobs.map(async ([name, promise]) => [name, await promise]));
    for (const [name, svg] of results) {
      const filename = `${name}-${theme}.svg`;
      await fs.writeFile(path.join(CARDS_DIR, filename), svg, "utf8");
      generated.push(filename);
    }
  }

  const readme = buildReadme(config);
  await fs.writeFile(README_PATH, readme, "utf8");

  console.log(
    `[render] Generated ${generated.length} SVG cards (${githubData.isSample ? "sample data mode" : "live GitHub data mode"}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error("[render] Error:", err);
  process.exit(1);
});
