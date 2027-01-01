/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Copia de las cabeceras que manda el servidor web en producción. La vista previa
// las manda igual para que las pruebas en navegador fallen aquí, y no en el aire,
// si algo choca con ellas. Si cambias una, cambia la otra.
const CABECERAS_PRODUCCION = {
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(self), accelerometer=(self)',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://static.arasaac.org https://*.arasaac.org; font-src 'self' https://fonts.gstatic.com data:; connect-src 'self' https://api.arasaac.org https://static.arasaac.org; media-src 'self' blob: mediastream:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self' https://board.edumind.es; form-action 'self';"
}

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      // La versión nueva no se instala sola: recargar a mitad de una
      // animación desconcierta. Se avisa y la persona decide cuándo.
      registerType: 'prompt',
      includeAssets: ['pictos/ARASAAC_NOTICE.txt'],
      // Único manifiesto de la app (el complemento lo enlaza en index.html)
      manifest: {
        id: 'motion-edumind-pwa',
        name: 'Motion EDUmind',
        short_name: 'Motion',
        description: 'Animaciones stop-motion foto a foto para el aula, con pictogramas, vídeo y juguetes ópticos. Todo se queda en el dispositivo.',
        lang: 'es',
        categories: ['education'],
        theme_color: '#fafbfc',
        background_color: '#fafbfc',
        start_url: '.',
        display: 'standalone',
        orientation: 'any',
        scope: '.',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,webmanifest,webp,woff2}'],
        maximumFileSizeToCacheInBytes: 3000000,
        runtimeCaching: [
          {
            urlPattern: /pictos\/catalogs\/.*\.json/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'picto-catalogs'
            }
          }
        ]
      }
    })
  ],
  build: {
    rollupOptions: {
      // Las dos guías se publican junto a la app (dist/guia-alumnado.html y dist/guia-docente.html)
      input: {
        main: 'index.html',
        guia: 'guia-alumnado.html',
        guiaDocente: 'guia-docente.html'
      },
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('pdf-lib')) return 'export-pdf'
          if (id.includes('jszip')) return 'export-zip'
          if (id.includes('idb')) return 'storage'
          if (id.includes('workbox-window')) return 'pwa-runtime'
          return 'vendor'
        }
      }
    }
  },
  server: {
    host: true
  },
  preview: {
    headers: CABECERAS_PRODUCCION
  }
})
