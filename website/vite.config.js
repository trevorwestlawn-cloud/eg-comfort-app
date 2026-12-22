import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  build: {
    rolldownOptions: {
      input: isSsrBuild ? undefined : { main: 'index.html', estimate: 'savings-estimate.html' },
    },
  },
}))
