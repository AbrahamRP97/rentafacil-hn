import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: { cssTarget: 'chrome100' },
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcovonly'],
      // El reporte va a coverage/ en la raíz del repo
      reportsDirectory: '../coverage',
      // Se mide la lógica pura (src/utils), que es lo que cubren las pruebas
      // unitarias. Las páginas de React quedan fuera: requieren pruebas de
      // componentes o E2E, que no forman parte de esta etapa.
      include: ['src/utils/**/*.js'],
    },
  },
})