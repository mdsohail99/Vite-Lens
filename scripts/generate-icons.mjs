import { writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const extDir = resolve(__dirname, '../extension');
mkdirSync(extDir, { recursive: true });

// We can generate modern SVG icons
const svgLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#090d16"/>
      <stop offset="100%" stop-color="#030712"/>
    </linearGradient>
    <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00f2fe"/>
      <stop offset="50%" stop-color="#4facfe"/>
      <stop offset="100%" stop-color="#7000ff"/>
    </linearGradient>
    <linearGradient id="borderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="rgba(0, 242, 254, 0.5)"/>
      <stop offset="100%" stop-color="rgba(112, 0, 255, 0.3)"/>
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <!-- Background Squircle -->
  <rect x="2" y="2" width="124" height="124" rx="28" fill="url(#bgGrad)" stroke="url(#borderGrad)" stroke-width="2"/>

  <!-- Optical Grid Guides -->
  <circle cx="64" cy="64" r="46" fill="none" stroke="rgba(255, 255, 255, 0.05)" stroke-width="1" stroke-dasharray="3 3"/>
  <line x1="64" y1="18" x2="64" y2="110" stroke="rgba(255, 255, 255, 0.04)" stroke-width="1"/>
  <line x1="18" y1="64" x2="110" y2="64" stroke="rgba(255, 255, 255, 0.04)" stroke-width="1"/>

  <!-- Outer Lens Ring -->
  <circle cx="64" cy="64" r="34" fill="none" stroke="url(#ringGrad)" stroke-width="6" filter="url(#glow)"/>

  <!-- Crosshair Reticle Notches -->
  <line x1="64" y1="20" x2="64" y2="28" stroke="#00f2fe" stroke-width="3.5" stroke-linecap="round"/>
  <line x1="64" y1="100" x2="64" y2="108" stroke="#00f2fe" stroke-width="3.5" stroke-linecap="round"/>
  <line x1="20" y1="64" x2="28" y2="64" stroke="#00f2fe" stroke-width="3.5" stroke-linecap="round"/>
  <line x1="100" y1="64" x2="108" y2="64" stroke="#00f2fe" stroke-width="3.5" stroke-linecap="round"/>

  <!-- Inner Focal Point -->
  <circle cx="64" cy="64" r="11" fill="#00f2fe"/>
  <circle cx="60" cy="60" r="3.5" fill="#ffffff" opacity="0.8"/>
</svg>`;

writeFileSync(resolve(extDir, 'icon.svg'), svgLogo);
console.log('Saved SVG icon to extension/icon.svg');
