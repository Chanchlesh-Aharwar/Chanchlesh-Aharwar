import {
  siCss,
  siDocker,
  siFastapi,
  siGit,
  siGithub,
  siHtml5,
  siInstagram,
  siJavascript,
  siMysql,
  siNodedotjs,
  siNumpy,
  siOpenjdk,
  siPandas,
  siPostgresql,
  siPython,
  siReact,
  siSpringboot,
} from "simple-icons";

const SIMPLE_ICON_MAP = {
  java: siOpenjdk,
  openjdk: siOpenjdk,
  springboot: siSpringboot,
  react: siReact,
  javascript: siJavascript,
  python: siPython,
  fastapi: siFastapi,
  nodedotjs: siNodedotjs,
  nodejs: siNodedotjs,
  mysql: siMysql,
  postgresql: siPostgresql,
  html5: siHtml5,
  css: siCss,
  css3: siCss,
  git: siGit,
  github: siGithub,
  docker: siDocker,
  numpy: siNumpy,
  pandas: siPandas,
  instagram: siInstagram,
};

// Minimal geometric line icons for brands/concepts absent from simple-icons
const GEOMETRIC_LINE_ICONS = {
  linkedin: (color) => `
    <rect x="2.5" y="2.5" width="19" height="19" rx="3.5" fill="none" stroke="${color}" stroke-width="1.8"/>
    <rect x="6.5" y="10" width="2.4" height="7.5" rx="0.6" fill="${color}"/>
    <circle cx="7.7" cy="7.1" r="1.4" fill="${color}"/>
    <path d="M11.6 17.5V10h2.3v1.1c.5-.8 1.4-1.3 2.5-1.3 1.9 0 3.1 1.2 3.1 3.4v4.3h-2.4v-3.8c0-1.1-.5-1.8-1.5-1.8s-1.6.7-1.6 1.8v3.8h-2.4z" fill="${color}"/>
  `,
  portfolio: (color) => `
    <circle cx="12" cy="12" r="9.2" fill="none" stroke="${color}" stroke-width="1.8"/>
    <ellipse cx="12" cy="12" rx="4.2" ry="9.2" fill="none" stroke="${color}" stroke-width="1.5"/>
    <line x1="2.8" y1="12" x2="21.2" y2="12" stroke="${color}" stroke-width="1.5"/>
    <line x1="4.4" y1="7.5" x2="19.6" y2="7.5" stroke="${color}" stroke-width="1.3"/>
    <line x1="4.4" y1="16.5" x2="19.6" y2="16.5" stroke="${color}" stroke-width="1.3"/>
  `,
  email: (color) => `
    <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill="none" stroke="${color}" stroke-width="1.8"/>
    <path d="M3.5 6l8.5 6.8L20.5 6" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  default: (color) => `
    <rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="${color}" stroke-width="1.8"/>
    <path d="M9 9l-3 3 3 3M15 9l3 3-3 3M13 8l-2 8" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
};

/**
 * Renders an icon centered inside a `size x size` box at (x, y).
 */
export function renderIcon(iconKey, { x = 0, y = 0, size = 28, color = "#E1141A", useBrandColor = false } = {}) {
  const key = String(iconKey || "").toLowerCase();
  const si = SIMPLE_ICON_MAP[key];
  const scale = (size / 24).toFixed(4);

  if (si) {
    const fillColor = useBrandColor && si.hex ? `#${si.hex}` : color;
    return `<g transform="translate(${x}, ${y}) scale(${scale})"><path d="${si.path}" fill="${fillColor}"/></g>`;
  }

  const lineRenderer = GEOMETRIC_LINE_ICONS[key] || GEOMETRIC_LINE_ICONS.default;
  return `<g transform="translate(${x}, ${y}) scale(${scale})">${lineRenderer(color)}</g>`;
}
