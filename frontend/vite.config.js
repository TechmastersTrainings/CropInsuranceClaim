import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Keep the initial bundle small: React, the router, charting and icon libraries are
// cached separately from application code. Vite 8's Rolldown honours manualChunks
// through the Rollup-compatible output options.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('recharts') || id.includes('d3-') || id.includes('victory')) return 'charts'
          if (id.includes('lucide-react')) return 'icons'
          if (id.includes('react-router') || id.includes('@remix-run')) return 'router'
          if (id.includes('react')) return 'react-vendor'
          return 'vendor'
        },
      },
    },
  },
})
