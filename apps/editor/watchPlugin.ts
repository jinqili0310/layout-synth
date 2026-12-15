/**
 * Vite's native resolver caches file lookups, including misses, and clears them only on the dev watcher's add and
 * unlink events. Workspace packages sit outside the app's root, so the watcher only knows their files one by one and
 * never sees a new file appear; an import written before its file then failed until a restart. Watching the
 * packages' directories delivers those events.
 */
import type { Plugin } from 'vite';

export function watchWorkspace(dirs: readonly string[]): Plugin {
  return {
    name: 'watch-workspace',
    apply: 'serve',
    configureServer(server) {
      server.watcher.add([...dirs]);
    },
  };
}
