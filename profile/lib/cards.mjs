import { renderIcon } from "./icons.mjs";
import { buildPixelTextMatrix } from "./pixel-font.mjs";
import {
  buildDelayClasses,
  buildEmbeddedFontCss,
  escapeXml,
  formatNumber,
  renderCardShell,
  shortHash,
  wrapText,
} from "./utils.mjs";

const CYCLE_DEFAULT = 12;

function getLangSliceColors(theme) {
  return theme === "dark"
    ? ["#FF5A5E", "#F59E0B", "#38BDF8", "#FB7185", "#A78BFA", "#94A3B8"]
    : ["#E1141A", "#D97706", "#0284C7", "#BE185D", "#7C3AED", "#64748B"];
}

function getContributionLevel(count, maxCount) {
  if (!count || count <= 0) return 0;
  if (maxCount <= 4) return Math.min(4, count);
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

function allocateHundredSquares(languages) {
  if (!Array.isArray(languages) || languages.length === 0) return [];
  const top = languages.slice(0, 5);
  const restPct = languages.slice(5).reduce((sum, l) => sum + (l.percentage || 0), 0);
  const items = top.map((l) => ({ name: l.name, percentage: l.percentage || 0 }));
  if (restPct > 0.05) {
    items.push({ name: "Other", percentage: Number(restPct.toFixed(2)) });
  }

  const totalPct = items.reduce((sum, l) => sum + l.percentage, 0) || 1;
  const exact = items.map((item) => (item.percentage / totalPct) * 100);
  const floored = exact.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, i) => ({ i, frac: v - floored[i] }))
    .sort((a, b) => b.frac - a.frac);

  for (let k = 0; k < order.length && remainder > 0; k += 1) {
    floored[order[k].i] += 1;
    remainder -= 1;
  }

  return items.map((item, idx) => ({
    ...item,
    squares: floored[idx],
  }));
}

/**
 * Card 1: Header (1280 x 420)
 */
export async function renderHeaderCard({ config, avatarGrid, theme, colors }) {
  const width = config.display.cardWidths.full;
  const height = 420;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;

  const displayName = config.profile.displayName || "AHARWAR";
  const role = config.profile.role || "";
  const location = config.profile.location || "";
  const educationShort = config.profile.education || "";
  const headerTag = `// DEVELOPER_PORTFOLIO`;
  const userTag = `@${config.profile.username}`;

  const allText = `${displayName}${role}${location}${educationShort}${headerTag}${userTag}`;
  const fontCss = await buildEmbeddedFontCss(allText, `${displayName}${headerTag}${userTag}`);

  // Left: 40x40 pixel avatar
  const gridSize = avatarGrid.length;
  const frameSize = 364;
  const cell = 8.6;
  const sq = 7.2;
  const gridOffset = (frameSize - gridSize * cell) / 2;
  const shades = colors.avatarShades;
  const waves = 20;

  const avatarRects = [];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const level = avatarGrid[r][c];
      const x = (28 + gridOffset + c * cell).toFixed(1);
      const y = (28 + gridOffset + r * cell).toFixed(1);
      const band = Math.min(waves - 1, Math.floor(((r + c) / (2 * (gridSize - 1))) * waves));

      if (level === -1) {
        avatarRects.push(
          `<rect class="av-bg av-w-${band}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="1.7" fill="${colors.squares[0]}" opacity="0.28"/>`
        );
      } else {
        const shadeIdx = theme === "light" ? shades.length - 1 - level : level;
        const fill = shades[Math.max(0, Math.min(shades.length - 1, shadeIdx))];
        avatarRects.push(
          `<rect class="av-fg av-w-${band}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="1.7" fill="${fill}"/>`
        );
      }
    }
  }

  // Right: 5x7 Pixel Font Name Matrix inside random contribution graph
  const { matrix, rows, cols } = buildPixelTextMatrix(displayName, { padX: 2, padY: 2 });
  const areaX = 420;
  const areaW = width - 28 - areaX;
  const matCell = Math.min(16.4, Math.floor((areaW - 36) / cols));
  const matSq = (matCell - 2.6).toFixed(1);
  const matWidth = cols * matCell;
  const matStartX = areaX + (areaW - matWidth) / 2;
  const matStartY = 86;

  const matrixRects = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = (matStartX + c * matCell).toFixed(1);
      const y = (matStartY + r * matCell).toFixed(1);
      const isLetter = matrix[r][c];
      // Deterministic pseudo-random level for the underlying contribution graph state
      const pseudoLevel = ((r * 13 + c * 7 + r * c) % 4);
      const bgFill = colors.squares[pseudoLevel === 0 ? 0 : pseudoLevel];
      const colBand = Math.min(23, Math.floor((c / Math.max(1, cols - 1)) * 24));

      if (isLetter) {
        const fgColor = theme === "dark" ? colors.squares[4] : colors.squares[3];
        matrixRects.push(
          `<rect x="${x}" y="${y}" width="${matSq}" height="${matSq}" rx="2.6" fill="${bgFill}" opacity="0.34"/>` +
            `<rect class="px-on px-c-${colBand}" x="${x}" y="${y}" width="${matSq}" height="${matSq}" rx="2.6" fill="${fgColor}"/>` +
            `<rect class="px-sweep px-s-${colBand}" x="${x}" y="${y}" width="${matSq}" height="${matSq}" rx="2.6" fill="#FFFFFF" opacity="0"/>`
        );
      } else {
        matrixRects.push(
          `<rect class="px-off px-c-${colBand}" x="${x}" y="${y}" width="${matSq}" height="${matSq}" rx="2.6" fill="${bgFill}" opacity="0.28"/>`
        );
      }
    }
  }

  const roleLines = wrapText(role, 80);
  const roleTextSvg = roleLines
    .map(
      (line, idx) =>
        `<text x="${areaX + 20}" y="${298 + idx * 20}" font-size="12.5" font-weight="700" fill="${colors.textPrimary}">${escapeXml(line)}</text>`
    )
    .join("\n");

  const metaY = 298 + roleLines.length * 20 + 22;

  const css = `
    @keyframes avatarRipple {
      0%, 54% { opacity: 1; transform: scale(1); }
      62%, 69% { opacity: 0.08; transform: scale(0.58); }
      78%, 100% { opacity: 1; transform: scale(1); }
    }
    @keyframes avatarBgRipple {
      0%, 54% { opacity: 0.28; }
      62%, 69% { opacity: 0.06; }
      78%, 100% { opacity: 0.28; }
    }
    @keyframes letterCycle {
      0%, 52% { opacity: 1; transform: scale(1); }
      60%, 70% { opacity: 0.14; transform: scale(0.75); }
      78%, 100% { opacity: 1; transform: scale(1); }
    }
    @keyframes lightSweep {
      0%, 18% { opacity: 0; }
      25% { opacity: 0.48; }
      34%, 100% { opacity: 0; }
    }
    .av-fg, .av-bg, .px-on {
      transform-box: fill-box;
      transform-origin: center;
    }
    ${buildDelayClasses("av-w", waves, 1.4, cycle, "avatarRipple")}
    ${Array.from({ length: waves }, (_, i) => {
      const delay = ((i / (waves - 1)) * 1.4).toFixed(3);
      return `.av-bg.av-w-${i} { animation: avatarBgRipple ${cycle}s ease-in-out ${delay}s infinite; }`;
    }).join("\n")}
    ${buildDelayClasses("px-c", 24, 1.3, cycle, "letterCycle")}
    ${buildDelayClasses("px-s", 24, 1.1, cycle, "lightSweep")}
  `;

  const body = `
    <rect x="28" y="28" width="${frameSize}" height="${frameSize}" rx="10" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1.5"/>
    ${avatarRects.join("\n")}

    <rect x="${areaX}" y="28" width="${areaW}" height="${frameSize}" rx="10" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1.5"/>
    <rect x="${areaX + 18}" y="46" width="10" height="10" rx="2" fill="${colors.squares[3]}"/>
    <text x="${areaX + 36}" y="55" font-size="12" font-weight="700" fill="${colors.textSecondary}" letter-spacing="0.8">${escapeXml(headerTag)}</text>
    <text x="${width - 46}" y="55" font-size="12" font-weight="700" text-anchor="end" fill="${colors.squares[3]}">${escapeXml(userTag)}</text>
    <line x1="${areaX + 18}" y1="68" x2="${width - 46}" y2="68" stroke="${colors.border}" stroke-width="1"/>

    ${matrixRects.join("\n")}

    <line x1="${areaX + 18}" y1="272" x2="${width - 46}" y2="272" stroke="${colors.border}" stroke-width="1"/>
    ${roleTextSvg}
    <rect x="${areaX + 20}" y="${metaY - 10}" width="10" height="10" rx="2" fill="${colors.squares[2]}"/>
    <text x="${areaX + 36}" y="${metaY}" font-size="12.5" fill="${colors.textSecondary}">${escapeXml(location)}</text>
    <text x="${width - 46}" y="${metaY}" font-size="12" text-anchor="end" fill="${colors.textSecondary}">${escapeXml(educationShort)}</text>
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: `${displayName} — Pixel-Art Developer Portfolio Header`,
    desc: `${config.profile.fullName}: ${role} in ${location}.`,
    fontCss,
    css,
    body,
  });
}

/**
 * Card 2: About Me — git log --graph (1280 x 400)
 */
export async function renderAboutCard({ config, githubData, theme, colors }) {
  const width = config.display.cardWidths.full;
  const height = 400;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;

  const earliestYear = githubData?.user?.earliestYear || config.profile.earliestVerifiedYear || 2023;
  const latestPushYear = githubData?.user?.latestPushAt
    ? githubData.user.latestPushAt.slice(0, 7)
    : null;

  const commits = config.aboutCommits.map((item) => {
    let msg = item.message;
    if (item.appendEarliestYear) {
      msg = `${msg} (${earliestYear}).`;
    }

    let dateLabel = item.fallbackDate;
    if (item.dateSource === "latestActivity") {
      dateLabel = latestPushYear || "Active";
    } else if (item.dateSource === "earliestYear") {
      dateLabel = githubData?.user?.createdAt
        ? githubData.user.createdAt.slice(0, 7)
        : String(earliestYear);
    } else if (item.dateSource?.startsWith("repo:")) {
      const repoName = item.dateSource.slice(5);
      const repoMeta = githubData?.repositories?.[repoName];
      if (repoMeta?.pushedAt) dateLabel = repoMeta.pushedAt.slice(0, 7);
    }

    return {
      hash: shortHash(msg),
      message: msg,
      date: dateLabel,
      ref: item.ref || "",
    };
  });

  const dossier = [
    { label: "EDUCATION", text: config.profile.education },
    { label: "EXPERIENCE", text: config.profile.experience },
    { label: "INTERNSHIP", text: config.profile.internship },
  ];

  const allText = [
    "git log --graph --oneline --decorate",
    "branch: main",
    "cat profile.meta",
    ...commits.flatMap((c) => [c.hash, c.message, c.date, c.ref]),
    ...dossier.flatMap((d) => [d.label, d.text]),
  ].join("");

  const fontCss = await buildEmbeddedFontCss(allText, allText);

  const rowStartY = 92;
  const rowGap = 72;
  const graphX = 64;

  const commitRowsSvg = commits
    .map((c, idx) => {
      const y = rowStartY + idx * rowGap;
      const lines = wrapText(c.message, 68);
      const isHead = c.ref.includes("HEAD");
      const refBadge = c.ref
        ? `<g transform="translate(184, ${y - 12})">
             <rect x="0" y="0" width="${c.ref.length * 7.2 + 16}" height="20" rx="4" fill="${
               isHead ? colors.squares[3] : colors.squares[0]
             }" stroke="${isHead ? colors.squares[3] : colors.border}" stroke-width="1"/>
             <text x="8" y="14" font-size="11" font-weight="700" fill="${
               isHead ? "#FFFFFF" : colors.textSecondary
             }">(${escapeXml(c.ref)})</text>
           </g>`
        : "";

      const lineSegment =
        idx < commits.length - 1
          ? `<rect class="br-seg br-s-${idx}" x="${graphX - 2}" y="${y + 10}" width="4" height="${
              rowGap - 18
            }" rx="2" fill="${colors.squares[2]}"/>`
          : "";

      const msgText = lines
        .map(
          (line, li) =>
            `<text x="98" y="${y + 24 + li * 18}" font-size="12.5" fill="${colors.textPrimary}">${escapeXml(line)}</text>`
        )
        .join("\n");

      return `
        ${lineSegment}
        <g class="commit-row cm-${idx}">
          ${
            isHead
              ? `<rect x="${graphX - 10}" y="${y - 10}" width="20" height="20" rx="4" fill="${colors.squares[2]}" opacity="0.25"/>`
              : ""
          }
          <rect x="${graphX - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="${
            isHead ? colors.squares[3] : colors.squares[2]
          }" stroke="${colors.bg}" stroke-width="2"/>
          <text x="98" y="${y + 3}" font-size="12.5" font-weight="700" fill="${colors.squares[3]}">* ${escapeXml(c.hash)}</text>
          ${refBadge}
          <text x="802" y="${y + 3}" font-size="11.5" font-weight="700" text-anchor="end" fill="${colors.textSecondary}">${escapeXml(c.date)}</text>
          ${msgText}
        </g>
      `;
    })
    .join("\n");

  let metaCursorY = 104;
  const dossierSvg = dossier
    .map((item, idx) => {
      const wrapped = wrapText(item.text, 44);
      const startY = metaCursorY;
      metaCursorY += 26 + wrapped.length * 17 + 16;
      const linesSvg = wrapped
        .map(
          (line, li) =>
            `<text x="874" y="${startY + 24 + li * 17}" font-size="11.8" fill="${colors.textPrimary}">${escapeXml(line)}</text>`
        )
        .join("\n");

      return `
        <g class="commit-row cm-${idx}">
          <rect x="874" y="${startY - 2}" width="8" height="8" rx="2" fill="${colors.squares[3]}"/>
          <text x="888" y="${startY + 6}" font-size="11" font-weight="700" fill="${colors.squares[3]}" letter-spacing="0.8">${escapeXml(item.label)}</text>
          ${linesSvg}
        </g>
      `;
    })
    .join("\n");

  const css = `
    @keyframes commitReveal {
      0%, 58% { opacity: 1; transform: translateY(0); }
      66%, 72% { opacity: 0.1; transform: translateY(6px); }
      82%, 100% { opacity: 1; transform: translateY(0); }
    }
    @keyframes branchGrow {
      0%, 58% { opacity: 1; transform: scaleY(1); }
      66%, 72% { opacity: 0.08; transform: scaleY(0.1); }
      82%, 100% { opacity: 1; transform: scaleY(1); }
    }
    .br-seg {
      transform-box: fill-box;
      transform-origin: top center;
    }
    ${buildDelayClasses("cm", commits.length, 1.1, cycle, "commitReveal")}
    ${buildDelayClasses("br-s", Math.max(1, commits.length - 1), 1.0, cycle, "branchGrow")}
  `;

  const body = `
    <rect x="28" y="20" width="${width - 56}" height="34" rx="8" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1"/>
    <rect x="42" y="32" width="10" height="10" rx="2" fill="${colors.squares[3]}"/>
    <rect x="58" y="32" width="10" height="10" rx="2" fill="${colors.squares[2]}"/>
    <rect x="74" y="32" width="10" height="10" rx="2" fill="${colors.squares[1]}"/>
    <text x="98" y="41" font-size="12" font-weight="700" fill="${colors.textPrimary}">git log --graph --oneline --decorate</text>
    <text x="${width - 44}" y="41" font-size="11.5" font-weight="700" text-anchor="end" fill="${colors.textSecondary}">branch: ${escapeXml(config.profile.branchName || "main")}</text>

    <rect x="28" y="66" width="794" height="310" rx="10" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1"/>
    ${commitRowsSvg}

    <rect x="838" y="66" width="414" height="310" rx="10" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1"/>
    <text x="860" y="88" font-size="11.5" font-weight="700" fill="${colors.textSecondary}">$ cat profile.meta</text>
    <line x1="856" y1="96" x2="1234" y2="96" stroke="${colors.border}" stroke-width="1"/>
    ${dossierSvg}
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: "About Me — Git Commit History",
    desc: "Chronological git log of Chanchlesh Aharwar's developer journey, education, and experience.",
    fontCss,
    css,
    body,
  });
}

/**
 * Card 3: Tech Stack (1280 x 350, 8 square tiles per row)
 */
export async function renderTechStackCard({ config, theme, colors }) {
  const width = config.display.cardWidths.full;
  const cols = config.display.techColumns || 8;
  const stack = config.techStack || [];
  const rows = Math.max(1, Math.ceil(stack.length / cols));

  const tileW = 136;
  const tileH = 114;
  const gapX = 16;
  const gapY = 16;
  const totalGridW = cols * tileW + (cols - 1) * gapX;
  const startX = (width - totalGridW) / 2;
  const startY = 74;
  const height = startY + rows * tileH + (rows - 1) * gapY + 28;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;

  const heading = "TECH STACK";
  const sub = `${stack.length} TECHNOLOGIES // ${cols}x${rows} MATRIX`;
  const allText = `${heading}${sub}${stack.map((t) => t.name).join("")}`;
  const fontCss = await buildEmbeddedFontCss(allText, allText);

  const tilesSvg = stack
    .map((tech, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = startX + c * (tileW + gapX);
      const y = startY + r * (tileH + gapY);
      const shadeColor = colors.squares[1 + ((r + c) % 3)];

      return `
        <g class="tech-tile tt-${idx}">
          <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1.5"/>
          <rect x="${x + tileW - 16}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${shadeColor}"/>
          <rect x="${x + 10}" y="${y + 10}" width="4" height="4" rx="1" fill="${colors.squares[0]}"/>
          ${renderIcon(tech.icon, {
            x: x + (tileW - 38) / 2,
            y: y + 22,
            size: 38,
            color: colors.textPrimary,
          })}
          <text x="${x + tileW / 2}" y="${y + 92}" font-size="12" font-weight="700" text-anchor="middle" fill="${colors.textPrimary}">${escapeXml(tech.name)}</text>
        </g>
      `;
    })
    .join("\n");

  const css = `
    @keyframes tileFlip {
      0%, 56% { opacity: 1; transform: scaleY(1) scaleX(1); }
      64%, 70% { opacity: 0.08; transform: scaleY(0.12) scaleX(0.92); }
      80%, 100% { opacity: 1; transform: scaleY(1) scaleX(1); }
    }
    .tech-tile {
      transform-box: fill-box;
      transform-origin: center;
    }
    ${buildDelayClasses("tt", stack.length, 1.4, cycle, "tileFlip")}
  `;

  const body = `
    <rect x="40" y="24" width="12" height="12" rx="2.5" fill="${colors.squares[3]}"/>
    <text x="62" y="35" font-size="15" font-weight="700" fill="${colors.textPrimary}" letter-spacing="0.8">${heading}</text>
    <text x="${width - 40}" y="35" font-size="11.5" font-weight="700" text-anchor="end" fill="${colors.textSecondary}">${escapeXml(sub)}</text>
    <line x1="40" y1="52" x2="${width - 40}" y2="52" stroke="${colors.border}" stroke-width="1"/>
    ${tilesSvg}
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: "Tech Stack",
    desc: `Technologies used by ${config.profile.fullName}: ${stack.map((s) => s.name).join(", ")}.`,
    fontCss,
    css,
    body,
  });
}

/**
 * Card 4: GitHub Stats (630 wide, stacked square towers with log scaling)
 */
export async function renderGithubStatsCard({ config, githubData, theme, colors }) {
  const width = config.display.cardWidths.half;
  const height = 380;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;
  const stats = githubData.stats;

  const metrics = [
    { key: "commits", label: "Commits", value: stats.totalCommits || 0 },
    { key: "prs", label: "PRs", value: stats.pullRequests || 0 },
    { key: "issues", label: "Issues", value: stats.issues || 0 },
    { key: "stars", label: "Stars", value: stats.stars || 0 },
    { key: "repos", label: "Repos", value: stats.publicRepos || 0 },
  ];

  const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(m.value + 1)));
  const maxBlocks = 10;

  const heading = "GITHUB STATS";
  const followersText = `Followers: ${formatNumber(stats.followers || 0)}`;
  const scaleNote = "LOG-SCALED SQUARE TOWERS";
  const allText = `${heading}${followersText}${scaleNote}SAMPLE DATA${metrics
    .map((m) => `${m.label}${formatNumber(m.value)}`)
    .join("")}`;
  const fontCss = await buildEmbeddedFontCss(allText, allText);

  const colW = 104;
  const gap = 12;
  const totalW = metrics.length * colW + (metrics.length - 1) * gap;
  const startX = (width - totalW) / 2;
  const baseY = 326;
  const blockW = 44;
  const blockH = 16;
  const blockGap = 4;

  const towersSvg = metrics
    .map((m, colIdx) => {
      const cx = startX + colIdx * (colW + gap) + colW / 2;
      const filledBlocks =
        m.value <= 0
          ? 0
          : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / maxLog) * maxBlocks)));

      const blocks = [];
      for (let b = 0; b < maxBlocks; b += 1) {
        const y = baseY - (b + 1) * (blockH + blockGap);
        const x = cx - blockW / 2;
        if (b < filledBlocks) {
          const level = Math.min(4, 1 + Math.floor((b / Math.max(1, filledBlocks - 1)) * 3.2));
          const stepIndex = colIdx * maxBlocks + b;
          blocks.push(
            `<rect class="stat-sq st-${stepIndex}" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${colors.squares[level]}"/>`
          );
        } else {
          blocks.push(
            `<rect x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${colors.squares[0]}" opacity="0.35"/>`
          );
        }
      }

      const numY = baseY - Math.max(1, filledBlocks) * (blockH + blockGap) - 9;
      return `
        ${blocks.join("\n")}
        <g class="stat-num sn-${colIdx}">
          <rect x="${cx - 24}" y="${numY - 14}" width="48" height="18" rx="4" fill="${colors.bg}"/>
          <text x="${cx}" y="${numY}" font-size="14" font-weight="700" text-anchor="middle" fill="${colors.textPrimary}">${escapeXml(formatNumber(m.value))}</text>
        </g>
        <text x="${cx}" y="${baseY + 22}" font-size="12" font-weight="700" text-anchor="middle" fill="${colors.textSecondary}">${escapeXml(m.label)}</text>
      `;
    })
    .join("\n");

  const css = `
    @keyframes dropTower {
      0%, 58% { opacity: 1; transform: translateY(0); }
      66%, 72% { opacity: 0.05; transform: translateY(-20px); }
      82%, 100% { opacity: 1; transform: translateY(0); }
    }
    @keyframes numFade {
      0%, 58% { opacity: 1; }
      66%, 74% { opacity: 0.15; }
      84%, 100% { opacity: 1; }
    }
    ${buildDelayClasses("st", metrics.length * maxBlocks, 1.4, cycle, "dropTower")}
    ${buildDelayClasses("sn", metrics.length, 0.9, cycle, "numFade")}
  `;

  const body = `
    <rect x="26" y="22" width="12" height="12" rx="2.5" fill="${colors.squares[3]}"/>
    <text x="46" y="33" font-size="14.5" font-weight="700" fill="${colors.textPrimary}" letter-spacing="0.6">${heading}</text>
    <text x="46" y="52" font-size="11" fill="${colors.textSecondary}">${scaleNote} · ${escapeXml(followersText)}</text>
    <line x1="26" y1="66" x2="${width - 26}" y2="66" stroke="${colors.border}" stroke-width="1"/>
    ${towersSvg}
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: "GitHub Stats",
    desc: `GitHub metrics: ${metrics.map((m) => `${m.label} ${m.value}`).join(", ")}.`,
    fontCss,
    css,
    body,
    sampleBadge: Boolean(githubData.isSample),
  });
}

/**
 * Card 5: Programming Languages (630 wide, 10x10 grid = 100% usage)
 */
export async function renderLanguagesCard({ config, githubData, theme, colors }) {
  const width = config.display.cardWidths.half;
  const height = 380;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;

  const slices = allocateHundredSquares(githubData.languages);
  const palette = getLangSliceColors(theme);

  const heading = "LANGUAGES";
  const sub = "10×10 USAGE MATRIX (1 SQUARE = 1%)";
  const allText = `${heading}${sub}SAMPLE DATA${slices
    .map((s) => `${s.name}${s.percentage.toFixed(1)}%`)
    .join("")}`;
  const fontCss = await buildEmbeddedFontCss(allText, allText);

  const sqColors = [];
  slices.forEach((slice, idx) => {
    const color = palette[idx % palette.length];
    for (let i = 0; i < slice.squares; i += 1) {
      sqColors.push(color);
    }
  });
  while (sqColors.length < 100) {
    sqColors.push(colors.squares[0]);
  }

  const gridStartX = 32;
  const gridStartY = 86;
  const cell = 26;
  const sqSize = 22;
  const waves = 20;

  const gridRects = [];
  for (let i = 0; i < 100; i += 1) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridStartX + c * cell;
    const y = gridStartY + r * cell;
    const band = Math.min(waves - 1, Math.floor((i / 99) * waves));
    gridRects.push(
      `<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${colors.squares[0]}" opacity="0.35"/>` +
        `<rect class="lang-sq lq-${band}" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${sqColors[i]}"/>`
    );
  }

  const legendStartX = 320;
  const legendStartY = 104;
  const legendSvg = slices
    .map((slice, idx) => {
      const y = legendStartY + idx * 40;
      const color = palette[idx % palette.length];
      return `
        <g class="lang-row lr-${idx}">
          <rect x="${legendStartX}" y="${y}" width="16" height="16" rx="3" fill="${color}"/>
          <text x="${legendStartX + 26}" y="${y + 13}" font-size="13" font-weight="700" fill="${colors.textPrimary}">${escapeXml(slice.name)}</text>
          <text x="${width - 32}" y="${y + 13}" font-size="13" font-weight="700" text-anchor="end" fill="${colors.textSecondary}">${slice.percentage.toFixed(1)}%</text>
          <rect x="${legendStartX}" y="${y + 22}" width="${width - 32 - legendStartX}" height="4" rx="2" fill="${colors.squares[0]}"/>
          <rect x="${legendStartX}" y="${y + 22}" width="${Math.max(
            6,
            ((width - 32 - legendStartX) * Math.min(100, slice.percentage)) / 100
          ).toFixed(1)}" height="4" rx="2" fill="${color}"/>
        </g>
      `;
    })
    .join("\n");

  const css = `
    @keyframes langFill {
      0%, 56% { opacity: 1; transform: scale(1); }
      64%, 70% { opacity: 0.08; transform: scale(0.55); }
      80%, 100% { opacity: 1; transform: scale(1); }
    }
    .lang-sq {
      transform-box: fill-box;
      transform-origin: center;
    }
    ${buildDelayClasses("lq", waves, 1.5, cycle, "langFill")}
  `;

  const body = `
    <rect x="26" y="22" width="12" height="12" rx="2.5" fill="${colors.squares[3]}"/>
    <text x="46" y="33" font-size="14.5" font-weight="700" fill="${colors.textPrimary}" letter-spacing="0.6">${heading}</text>
    <text x="46" y="52" font-size="11" fill="${colors.textSecondary}">${sub}</text>
    <line x1="26" y1="66" x2="${width - 26}" y2="66" stroke="${colors.border}" stroke-width="1"/>
    ${gridRects.join("\n")}
    ${legendSvg}
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: "Programming Languages",
    desc: `Language breakdown: ${slices.map((s) => `${s.name} ${s.percentage}%`).join(", ")}.`,
    fontCss,
    css,
    body,
    sampleBadge: Boolean(githubData.isSample),
  });
}

/**
 * Card 6: Contribution Streak (1280 x 320, full-year graph + sequential longest-streak animation)
 */
export async function renderStreakCard({ config, githubData, theme, colors }) {
  const width = config.display.cardWidths.full;
  const height = 320;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;
  const cal = githubData.calendar;
  const weeks = (cal.weeks || []).slice(-53);

  const longestSet = new Set(cal.longestStreakDates || []);
  const orderedStreakDates = [...(cal.longestStreakDates || [])].sort();

  const kpis = [
    { label: "TOTAL CONTRIBUTIONS", value: formatNumber(cal.totalContributions || 0) },
    { label: "CURRENT STREAK", value: `${cal.currentStreak || 0} days` },
    { label: "LONGEST STREAK", value: `${cal.longestStreak || 0} days` },
    {
      label: "LONGEST STREAK DATES",
      value:
        cal.longestStreakStart && cal.longestStreakEnd
          ? `${cal.longestStreakStart} → ${cal.longestStreakEnd}`
          : "N/A",
    },
  ];

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const allText = `CONTRIBUTION STREAK SAMPLE DATA Less More Mon Wed Fri ${months.join("")}${kpis
    .map((k) => `${k.label}${k.value}`)
    .join("")}`;
  const fontCss = await buildEmbeddedFontCss(allText, allText);

  // KPI strip
  const kpiW = 288;
  const kpiGap = 16;
  const kpiStartX = (width - (4 * kpiW + 3 * kpiGap)) / 2;
  const kpiSvg = kpis
    .map((k, idx) => {
      const x = kpiStartX + idx * (kpiW + kpiGap);
      return `
        <rect x="${x}" y="52" width="${kpiW}" height="52" rx="8" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1"/>
        <text x="${x + 14}" y="70" font-size="10" font-weight="700" fill="${colors.textSecondary}" letter-spacing="0.6">${escapeXml(k.label)}</text>
        <text x="${x + 14}" y="93" font-size="${idx === 3 ? 13 : 16}" font-weight="700" fill="${
          idx === 2 ? colors.squares[3] : colors.textPrimary
        }">${escapeXml(k.value)}</text>
      `;
    })
    .join("\n");

  const maxCount = Math.max(
    1,
    ...weeks.flatMap((w) => w.map((d) => d.count || 0))
  );

  const cell = 21.8;
  const sq = 18;
  const graphStartX = 72;
  const graphStartY = 136;

  const monthLabels = [];
  let lastMonth = -1;
  weeks.forEach((week, wIdx) => {
    const firstDay = week[0];
    if (!firstDay?.date) return;
    const m = Number(firstDay.date.slice(5, 7)) - 1;
    if (m !== lastMonth && wIdx < weeks.length - 1) {
      lastMonth = m;
      monthLabels.push(
        `<text x="${(graphStartX + wIdx * cell).toFixed(1)}" y="${graphStartY - 8}" font-size="10.5" fill="${colors.textSecondary}">${months[m]}</text>`
      );
    }
  });

  const streakOrderMap = new Map();
  orderedStreakDates.forEach((d, idx) => streakOrderMap.set(d, idx));
  const streakTotal = Math.max(1, orderedStreakDates.length);

  const dayRects = [];
  weeks.forEach((week, wIdx) => {
    week.forEach((day, dIdx) => {
      const x = (graphStartX + wIdx * cell).toFixed(1);
      const y = (graphStartY + dIdx * cell).toFixed(1);
      const lvl = getContributionLevel(day.count, maxCount);
      const baseFill = colors.squares[lvl];
      const isStreak = longestSet.has(day.date);

      if (isStreak) {
        const sIdx = streakOrderMap.get(day.date) || 0;
        const band = Math.min(23, Math.floor((sIdx / streakTotal) * 24));
        const highlightFill = theme === "dark" ? "#FFFFFF" : "#1E0B0C";
        dayRects.push(
          `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${baseFill}"/>` +
            `<rect class="stk-sq stk-${band}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${colors.squares[4]}" stroke="${highlightFill}" stroke-width="1.4"/>`
        );
      } else {
        dayRects.push(
          `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${baseFill}"/>`
        );
      }
    });
  });

  const legendX = width - 196;
  const legendY = 294;
  const legendSquares = colors.squares
    .map(
      (c, i) =>
        `<rect x="${legendX + 42 + i * 16}" y="${legendY - 10}" width="12" height="12" rx="2.5" fill="${c}"/>`
    )
    .join("\n");

  const css = `
    @keyframes streakIgnite {
      0%, 16% { opacity: 1; transform: scale(1); }
      24%, 34% { opacity: 0.2; transform: scale(0.72); }
      44%, 82% { opacity: 1; transform: scale(1.08); }
      90%, 100% { opacity: 1; transform: scale(1); }
    }
    .stk-sq {
      transform-box: fill-box;
      transform-origin: center;
    }
    ${buildDelayClasses("stk", 24, 1.8, cycle, "streakIgnite")}
  `;

  const body = `
    <rect x="40" y="20" width="12" height="12" rx="2.5" fill="${colors.squares[3]}"/>
    <text x="60" y="31" font-size="14.5" font-weight="700" fill="${colors.textPrimary}" letter-spacing="0.6">CONTRIBUTION STREAK</text>
    ${kpiSvg}
    ${monthLabels.join("\n")}
    <text x="58" y="${graphStartY + 1 * cell + 13}" font-size="10.5" text-anchor="end" fill="${colors.textSecondary}">Mon</text>
    <text x="58" y="${graphStartY + 3 * cell + 13}" font-size="10.5" text-anchor="end" fill="${colors.textSecondary}">Wed</text>
    <text x="58" y="${graphStartY + 5 * cell + 13}" font-size="10.5" text-anchor="end" fill="${colors.textSecondary}">Fri</text>
    ${dayRects.join("\n")}
    <text x="${legendX + 34}" y="${legendY}" font-size="10.5" text-anchor="end" fill="${colors.textSecondary}">Less</text>
    ${legendSquares}
    <text x="${legendX + 128}" y="${legendY}" font-size="10.5" fill="${colors.textSecondary}">More</text>
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: "Contribution Streak",
    desc: `Total contributions: ${cal.totalContributions}, Longest streak: ${cal.longestStreak} days.`,
    fontCss,
    css,
    body,
    sampleBadge: Boolean(githubData.isSample),
  });
}

/**
 * Card 7a: Projects Heading (1280 x 72)
 */
export async function renderProjectsHeadingCard({ config, theme, colors }) {
  const width = config.display.cardWidths.full;
  const height = 72;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;
  const title = "FEATURED PROJECTS";
  const right = `${config.projects.length} VERIFIED REPOSITORIES`;
  const fontCss = await buildEmbeddedFontCss(`${title}${right}`, `${title}${right}`);

  const barSquares = Array.from({ length: 16 }, (_, i) => {
    const x = width - 40 - (16 - i) * 14;
    const shade = colors.squares[1 + (i % 4)];
    return `<rect class="ph-sq ph-${i}" x="${x}" y="44" width="10" height="10" rx="2" fill="${shade}"/>`;
  }).join("\n");

  const css = `
    @keyframes barWave {
      0%, 58% { opacity: 1; transform: scale(1); }
      68%, 74% { opacity: 0.15; transform: scale(0.5); }
      84%, 100% { opacity: 1; transform: scale(1); }
    }
    .ph-sq { transform-box: fill-box; transform-origin: center; }
    ${buildDelayClasses("ph", 16, 1.0, cycle, "barWave")}
  `;

  const body = `
    <rect x="28" y="28" width="14" height="14" rx="3" fill="${colors.squares[3]}"/>
    <text x="52" y="40" font-size="16" font-weight="700" fill="${colors.textPrimary}" letter-spacing="1">${title}</text>
    <text x="${width - 40}" y="32" font-size="11.5" font-weight="700" text-anchor="end" fill="${colors.textSecondary}">${escapeXml(right)}</text>
    ${barSquares}
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: "Featured Projects Heading",
    desc: "Verified public GitHub repositories built by Chanchlesh Aharwar.",
    fontCss,
    css,
    body,
  });
}

/**
 * Card 7b: Individual Project Card (630 x 236)
 */
export async function renderProjectCard({ config, project, githubData, theme, colors }) {
  const width = config.display.cardWidths.half;
  const height = 236;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;

  const repoMeta = githubData?.repositories?.[project.repo];
  const lang = repoMeta?.primaryLanguage || project.language || "Code";
  const tags = (project.tags || []).slice(0, 3);
  const slug = `${config.profile.username}/${project.repo}`;
  const starsText = repoMeta?.stars > 0 ? `★ ${repoMeta.stars}` : "REPO ↗";

  const descLines = wrapText(project.description, 56).slice(0, 2);
  const allText = `${project.name}${slug}${starsText}${lang}${tags.join("")}${descLines.join("")}`;
  const fontCss = await buildEmbeddedFontCss(allText, allText);

  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text x="28" y="${108 + idx * 21}" font-size="13" fill="${colors.textSecondary}">${escapeXml(line)}</text>`
    )
    .join("\n");

  let tagX = width - 28;
  const tagsSvg = [...tags]
    .reverse()
    .map((tag) => {
      const w = tag.length * 7.6 + 20;
      tagX -= w + 8;
      return `
        <rect x="${tagX + 8}" y="178" width="${w}" height="26" rx="5" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1"/>
        <text x="${tagX + 8 + w / 2}" y="195" font-size="11.5" font-weight="700" text-anchor="middle" fill="${colors.textPrimary}">${escapeXml(tag)}</text>
      `;
    })
    .join("\n");

  const accentGrid = Array.from({ length: 12 }, (_, i) => {
    const x = 28 + i * 16;
    const fill = colors.squares[1 + (i % 4)];
    return `<rect class="prj-sq ps-${i}" x="${x}" y="18" width="10" height="6" rx="1.5" fill="${fill}"/>`;
  }).join("\n");

  const css = `
    @keyframes prjPulse {
      0%, 58% { opacity: 1; transform: scale(1); }
      68%, 74% { opacity: 0.15; transform: scale(0.6); }
      84%, 100% { opacity: 1; transform: scale(1); }
    }
    .prj-sq { transform-box: fill-box; transform-origin: center; }
    ${buildDelayClasses("ps", 12, 1.0, cycle, "prjPulse")}
  `;

  const body = `
    ${accentGrid}
    <text x="${width - 28}" y="35" font-size="11.5" font-weight="700" text-anchor="end" fill="${colors.squares[3]}">${escapeXml(starsText)}</text>

    <rect x="28" y="48" width="12" height="12" rx="2.5" fill="${colors.squares[3]}"/>
    <text x="48" y="60" font-size="19" font-weight="700" fill="${colors.textPrimary}">${escapeXml(project.name)}</text>
    <text x="28" y="80" font-size="11.5" fill="${colors.textSecondary}">${escapeXml(slug)}</text>

    ${descSvg}

    <line x1="28" y1="162" x2="${width - 28}" y2="162" stroke="${colors.border}" stroke-width="1"/>
    <rect x="28" y="185" width="12" height="12" rx="2.5" fill="${colors.squares[2]}"/>
    <text x="48" y="195" font-size="12.5" font-weight="700" fill="${colors.textPrimary}">${escapeXml(lang)}</text>
    ${tagsSvg}
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: `Project: ${project.name}`,
    desc: `${project.name} (${slug}) — ${project.description}`,
    fontCss,
    css,
    body,
  });
}

/**
 * Card 8: Social Link Button (300 x 116)
 */
export async function renderSocialCard({ config, social, theme, colors }) {
  const width = config.display.cardWidths.social;
  const height = 116;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;

  const allText = `${social.label}${social.handle}↗`;
  const fontCss = await buildEmbeddedFontCss(allText, allText);

  const cornerDots = Array.from({ length: 4 }, (_, i) => {
    const x = width - 72 + i * 13;
    return `<rect class="soc-sq ss-${i}" x="${x}" y="20" width="8" height="8" rx="2" fill="${colors.squares[1 + i]}"/>`;
  }).join("\n");

  const css = `
    @keyframes socBlink {
      0%, 58% { opacity: 1; transform: scale(1); }
      68%, 74% { opacity: 0.15; transform: scale(0.55); }
      84%, 100% { opacity: 1; transform: scale(1); }
    }
    .soc-sq { transform-box: fill-box; transform-origin: center; }
    ${buildDelayClasses("ss", 4, 0.7, cycle, "socBlink")}
  `;

  const handleSize = social.handle.length > 22 ? 10.5 : 11.5;

  const body = `
    <rect x="20" y="24" width="68" height="68" rx="10" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1.5"/>
    ${renderIcon(social.icon, {
      x: 38,
      y: 42,
      size: 32,
      color: colors.squares[3],
    })}
    ${cornerDots}
    <text x="104" y="54" font-size="16" font-weight="700" fill="${colors.textPrimary}">${escapeXml(social.label)}</text>
    <text x="104" y="76" font-size="${handleSize}" fill="${colors.textSecondary}">${escapeXml(social.handle)}</text>
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: `${social.label} — ${social.handle}`,
    desc: `Connect with ${config.profile.fullName} on ${social.label}.`,
    fontCss,
    css,
    body,
  });
}

/**
 * Card 9: Terminal Footer (1280 x 136)
 */
export async function renderFooterCard({ config, theme, colors }) {
  const width = config.display.cardWidths.full;
  const height = 136;
  const cycle = config.display.cycleSeconds || CYCLE_DEFAULT;

  const branch = config.profile.branchName || "main";
  const prompt = `${config.profile.username.toLowerCase()}@github:~$`;
  const cmd = `git push origin ${branch}`;
  const status = "Everything up-to-date";
  const pct = "100%";

  const fontCss = await buildEmbeddedFontCss(`${prompt}${cmd}${status}${pct}`, `${prompt}${cmd}${status}${pct}`);

  const totalBars = 24;
  const barX = 40;
  const barY = 76;
  const barSq = 14;
  const barGap = 5;

  const progressSquares = Array.from({ length: totalBars }, (_, i) => {
    const x = barX + i * (barSq + barGap);
    const shade = colors.squares[1 + Math.floor((i / totalBars) * 4)];
    return (
      `<rect x="${x}" y="${barY}" width="${barSq}" height="${barSq}" rx="3" fill="${colors.squares[0]}" opacity="0.45"/>` +
      `<rect class="ft-sq fs-${i}" x="${x}" y="${barY}" width="${barSq}" height="${barSq}" rx="3" fill="${shade}"/>`
    );
  }).join("\n");

  const statusX = barX + totalBars * (barSq + barGap) + 18;

  const css = `
    @keyframes pushProgress {
      0%, 52% { opacity: 1; transform: scale(1); }
      60%, 66% { opacity: 0.08; transform: scale(0.5); }
      76%, 100% { opacity: 1; transform: scale(1); }
    }
    @keyframes statusConfirm {
      0%, 52% { opacity: 1; }
      60%, 76% { opacity: 0.15; }
      84%, 100% { opacity: 1; }
    }
    .ft-sq { transform-box: fill-box; transform-origin: center; }
    .ft-status { animation: statusConfirm ${cycle}s ease-in-out infinite; }
    ${buildDelayClasses("fs", totalBars, 1.4, cycle, "pushProgress")}
  `;

  const body = `
    <rect x="28" y="20" width="${width - 56}" height="96" rx="10" fill="${colors.surface}" stroke="${colors.border}" stroke-width="1.5"/>
    <text x="42" y="50" font-size="13.5" font-weight="700" fill="${colors.squares[3]}">${escapeXml(prompt)}</text>
    <text x="${42 + prompt.length * 8.4 + 10}" y="50" font-size="13.5" font-weight="700" fill="${colors.textPrimary}">${escapeXml(cmd)}</text>
    ${progressSquares}
    <g class="ft-status">
      <text x="${statusX}" y="88" font-size="13" font-weight="700" fill="${colors.textSecondary}">${pct}</text>
      <rect x="${statusX + 46}" y="77" width="10" height="10" rx="2.5" fill="${colors.squares[3]}"/>
      <text x="${statusX + 64}" y="88" font-size="13.5" font-weight="700" fill="${colors.textPrimary}">${status}</text>
    </g>
  `;

  return renderCardShell({
    width,
    height,
    theme,
    colors,
    title: "Terminal Footer",
    desc: `${cmd} — ${status}.`,
    fontCss,
    css,
    body,
  });
}
