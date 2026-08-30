import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync('C:/Users/moham/.gemini/antigravity/brain/8ed13de9-47b9-407e-a73b-83954b3b6621/.system_generated/steps/446/output.txt', 'utf-8');

const lines = raw.split('\n');
for (const line of lines) {
  if (line.trim().startsWith('"{\\"16\\":')) {
    const unescaped = JSON.parse(line.trim());
    const data = JSON.parse(unescaped);
    for (const [size, b64] of Object.entries(data)) {
      const buf = Buffer.from(b64, 'base64');
      writeFileSync(resolve(__dirname, `../extension/icon-${size}.png`), buf);
      console.log(`Saved extension/icon-${size}.png (${buf.length} bytes)`);
    }
    break;
  }
}
