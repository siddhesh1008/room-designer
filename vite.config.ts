import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the built app also works from a sub-folder.
export default defineConfig({ plugins: [react()], base: './', build: { chunkSizeWarningLimit: 1200 } })
