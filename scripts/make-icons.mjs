/** Dessine l'icône de Clairbois en SVG puis produit toutes les tailles PNG. Usage : npm run icons */
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

// Sapin à facettes, souche et hache. Le dessin tient dans la zone sûre des icônes adaptatives (80 %).
const art = `
  <path d="M86 372 256 288l170 84-170 86z" fill="#86bd4e"/>
  <path d="M86 372 256 458v28L86 398z" fill="#8a5a3a"/><path d="M426 372 256 458v28l170-88z" fill="#6b442e"/>
  <path d="M86 372 256 288l40 20-170 84z" fill="#9fd05f"/>
  <path d="M206 330h44v62l-22 11-22-11z" fill="#7a4f33"/><path d="M228 330h22v62l-22 11z" fill="#5d3a26"/>
  <path d="M228 206 124 330l104 40z" fill="#4fa35a"/><path d="M228 206l104 124-104 40z" fill="#2f7a4c"/>
  <path d="M228 138 140 252l88 32z" fill="#63b86a"/><path d="M228 138l88 114-88 32z" fill="#3b8f57"/>
  <path d="M228 66l-68 108 68 26z" fill="#86d07f"/><path d="M228 66l68 108-68 26z" fill="#4aa564"/>
  <path d="M330 372v28l31 15 31-15v-28z" fill="#8a5631"/><path d="M361 387v28l31-15v-28z" fill="#6b4024"/>
  <ellipse cx="361" cy="371" rx="31" ry="16" fill="#f0c987"/><ellipse cx="361" cy="371" rx="17" ry="8.500" fill="none" stroke="#c98d53" stroke-width="4"/>
  <path d="M356 372 402 238l15 5-46 133z" fill="#c98d53"/><path d="M364 374l45-133 8 2-46 133z" fill="#a86f3d"/>
  <path d="M384 222l54 19-8 24-54-19z" fill="#5c676d"/><path d="M438 241c22-4 36-16 42-34 10 26 0 62-24 84-2-14-12-24-26-26z" fill="#c9d3d6"/><path d="M480 207c10 26 0 62-24 84-1-6-3-11-6-15 16-19 25-44 30-69z" fill="#fffaf0"/>`;
const sky = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7ad"/><stop offset="1" stop-color="#f4b85f"/></linearGradient></defs>`;
const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${sky}${inner}</svg>`;

const rounded = wrap(`<rect width="512" height="512" rx="112" fill="url(#g)"/><g transform="translate(-12 -6)">${art}</g>`);
const square = wrap(`<rect width="512" height="512" fill="url(#g)"/><g transform="translate(-12 -6)">${art}</g>`);
const maskable = wrap(`<rect width="512" height="512" fill="url(#g)"/><g transform="translate(256 256) scale(.74) translate(-276 -272)">${art}</g>`);

const out = new URL('../public/icons/', import.meta.url);
await mkdir(out, { recursive: true });
await writeFile(new URL('favicon.svg', out), rounded);
const png = (svg, size, name) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(decodeURIComponent(new URL(name, out).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
await Promise.all([
  png(rounded, 48, 'favicon-48.png'), png(rounded, 192, 'icon-192.png'), png(rounded, 512, 'icon-512.png'),
  png(maskable, 192, 'maskable-192.png'), png(maskable, 512, 'maskable-512.png'), png(square, 180, 'apple-touch-icon.png'),
]);
console.log('Icônes écrites dans public/icons');
