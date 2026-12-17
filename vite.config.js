import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';

export default defineConfig(({ isSsrBuild }) => ({
    // Ancienne version servie jusqu'à la fin du build : pas de site en panne pendant une mise à jour
    build: { emptyOutDir: Boolean(isSsrBuild) },
    plugins: [
        laravel({
            input: 'resources/js/app.jsx',
            ssr: 'resources/js/ssr.jsx',
            refresh: true,
        }),
        react(),
    ],
}));
