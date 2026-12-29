import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwind(), { name: 'retrospace-favicon', apply: 'build', writeBundle(options) { const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAAAYFBMVEVSpNccb6Aij7UnKFJVWK8eJksAAAA0rcdNyd8ZLEyckfEcKU0iT3JvasjZe8fQgtZNOZFoV2ic5fj5saA9xeCkbsmpZZlTOGZEi7fQdLoAAIAAQECceHwVNE8bKkwlHEiPjbU5AAAAIHRSTlP////+/4cA//9r/xH//////////////////wIE//7+/t9OU70AAAFnSURBVHjadZPploIwDEbTBSm2ZRF3x/L+bznZiug43x/l3JukcBrYUWL3JZEREG6ebyma7iFCfH7npTSRhP+4I+OOwqZ/MsakavzwlB2sDZINGGhby8o0T/TzgE4549BSrClumud5wildFWo5cWvNRpAjmLWcuLWpjmhESNty6mC8Pzts4FSwdbpiTD71/flSBWg/uRnHfuhvFxHSH2yMK86f+rMI5o23+ie9Ca/y4/EIktz364hX9xbfR4On1EOmyuVzVT7cnAjlWcthbQ8wEGcBv5fRw4eV74fhhHxBAbnP+m4BDhLiHrkIPqtgazny7D1yFlwAV+iumCtAILzH8uzHRYVrABxDhlRjsFwasAAh8x1LRjljP6rQUQd8HH3m4v3BS3jCgjeqJP42QiErlgEkROyth/dQKfZTIcKu4yXg6+NfUd7gXtybdVU2Ee4ir17zwZcaF3V5u++cVpMFXv/mI3X9fwEW+jNhlNZ8zQAAAABJRU5ErkJggg==', 'base64'); const dir = resolve(options.dir ?? 'dist'); writeFileSync(resolve(dir, 'favicon.png'), png); const header = Buffer.alloc(22); header.writeUInt16LE(1,2); header.writeUInt16LE(1,4); header[6]=32; header[7]=32; header.writeUInt16LE(1,10); header.writeUInt16LE(32,12); header.writeUInt32LE(png.length,14); header.writeUInt32LE(22,18); writeFileSync(resolve(dir, 'favicon.ico'), Buffer.concat([header,png])); } }],
  // CSP allows same-origin fonts only, including the smallest language subsets.
  build: { assetsInlineLimit: file => file.endsWith('.woff2') ? false : undefined },
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:3100', ws: true } }
  }
});
