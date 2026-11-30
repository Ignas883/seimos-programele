import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages adresas: https://ignas883.github.io/seimos-programele/
export default defineConfig({
  plugins: [react()],
  base: '/seimos-programele/',
})
