import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { execFile } from 'child_process';

/**
 * Demo only: Bluetooth connection state of a paired device as Windows sees it, so the CWT-CQMS screens can show
 * "connected / not connected" for the real U-WAVE device in any browser. GET /__p2/bt-status?addr=CCB54CD644F4
 * → { found, name, connected }. Runs on the demo machine only (dev server), reads PnP properties via PowerShell.
 */
function bluetoothStatusPlugin(): Plugin {
  const cache = new Map<string, { at: number; body: string; pending?: Promise<string> }>();
  const CACHE_MS = 2000;
  const read = (addr: string) =>
    new Promise<string>((resolve) => {
      const script = [
        `$d = Get-PnpDevice -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -like 'BTHLE\\DEV_${addr}*' -or $_.InstanceId -like 'BTHENUM\\DEV_${addr}*' } | Select-Object -First 1`,
        `if (-not $d) { '{"found":false,"connected":false}'; exit }`,
        `$c = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName '{83DA6326-97A6-4088-9453-A1923F573B29} 15' -ErrorAction SilentlyContinue).Data`,
        `@{ found = $true; name = $d.FriendlyName; connected = [bool]$c } | ConvertTo-Json -Compress`,
      ].join('; ');
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 8000, windowsHide: true }, (err, stdout) => {
        const out = stdout.trim();
        resolve(!err && out.startsWith('{') ? out : '{"found":false,"connected":false,"error":true}');
      });
    });

  return {
    name: 'p2-bluetooth-status',
    configureServer(server) {
      server.middlewares.use('/__p2/bt-status', (req, res) => {
        const addr = new URL(req.url ?? '', 'http://x').searchParams.get('addr')?.replace(/[:-]/g, '').toUpperCase() ?? '';
        res.setHeader('Content-Type', 'application/json');
        if (!/^[0-9A-F]{12}$/.test(addr)) {
          res.statusCode = 400;
          res.end('{"error":"addr"}');
          return;
        }
        const hit = cache.get(addr);
        if (hit && Date.now() - hit.at < CACHE_MS) {
          res.end(hit.body);
          return;
        }
        const pending = hit?.pending ?? read(addr);
        cache.set(addr, { at: hit?.at ?? 0, body: hit?.body ?? '', pending });
        void pending.then((body) => {
          cache.set(addr, { at: Date.now(), body });
          res.end(body);
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), bluetoothStatusPlugin()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    // Bản demo chạy cạnh prototype Phase 2 (5174) và c-qms-prototype (5173).
    port: 5175,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },
  // `vite preview` serves the production build (the way the kiosk should run — no dev/HMR/StrictMode
  // double-mount). Mirror the dev proxy so /api reaches the backend.
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },
});
