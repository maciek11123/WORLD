import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          hub: path.resolve(__dirname, 'hub.html'),
          game: path.resolve(__dirname, 'game.html'),
          flower: path.resolve(__dirname, 'flower-v1-editor.html'),
          grassv2: path.resolve(__dirname, 'grass-editor-v2.html'),
          treesdemo: path.resolve(__dirname, 'trees-demo.html'),
          treeviewer: path.resolve(__dirname, 'single-tree-view.html')
        }
      }
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
