import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { readdirSync } from 'node:fs';

function characterAssets() {
  const virtual='virtual:character-assets', resolved='\0'+virtual;
  const dir=resolve('public/assets');
  return {
    name:'character-assets',
    resolveId(id) { if (id===virtual) return resolved; },
    load(id) {
      if (id===resolved) return 'export default '+JSON.stringify(
        readdirSync(dir).filter(name=>/^dir_character_.*\.png$/i.test(name)).sort()
      );
    },
    configureServer(server) {
      server.watcher.add(dir);
      const refresh=file=>{
        if (!file.includes('dir_character_')) return;
        const mod=server.moduleGraph.getModuleById(resolved);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({type:'full-reload'});
      };
      server.watcher.on('add',refresh).on('unlink',refresh);
    }
  };
}
export default defineConfig({
  base:'./',
  plugins:[characterAssets()],
  build:{rollupOptions:{input:{game:resolve('index.html'),debug:resolve('debug.html')}}}
});
