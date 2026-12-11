import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  // URLs absolutas: evita quebra apos login em /ControleViagens (sem barra final).
  base: '/ControleViagens/',
  plugins: [react()],
  server: {
    port: 3001, // Porta 3001 para o frontend
    host: '0.0.0.0', // Acessível em todos os endereços de rede
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Garantir que todos os assets sejam carregados corretamente
    rollupOptions: {
      output: {
        assetFileNames: 'assets/[name]-[hash][extname]',
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
  },
})
