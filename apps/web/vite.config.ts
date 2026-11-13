import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// DEV_HTTPS=1 (pnpm dev:https): self-signed HTTPS so phones may use the camera for the badge photo.
const https = process.env.DEV_HTTPS === '1';

export default defineConfig({
  plugins: [react(), ...(https ? [basicSsl()] : [])],
  server: {
    host: true, // listen on IPv4 + LAN so phones on the same Wi-Fi can test
    port: 5173,
    proxy: { '/socket.io': { target: 'http://localhost:3001', ws: true } },
  },
});
