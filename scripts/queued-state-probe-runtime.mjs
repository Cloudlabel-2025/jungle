// Test-only preload for an owned disposable server. No application endpoint,
// production flag, auth bypass, request body inspection or live configuration.
import './phase-nineteen-runtime.mjs';
import { AsyncLocalStorage, AsyncResource } from 'node:async_hooks';
import { Server } from 'node:http';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const directory = process.env.P19_STATE_PROBE_DIRECTORY;
if (process.env.P19_DISPOSABLE === 'yes' && directory) {
  const context = new AsyncLocalStorage(), events = [];
  const record = (id, phase) => {
    events.push({ id, phase, at: Date.now() });
    writeFileSync(join(directory, 'events.json'), JSON.stringify(events));
  };
  const emit = Server.prototype.emit;
  Server.prototype.emit = function(event, ...args) {
    if (event === 'request' && args[0].url?.split('?')[0] === '/api/state') {
      const marker = args[0].headers['x-p19-state-probe'];
      if (typeof marker === 'string' && /^[a-z0-9-]{1,60}$/.test(marker))
        return context.run(marker, () => emit.call(this, event, ...args));
    }
    return emit.call(this, event, ...args);
  };
  const bind = AsyncResource.bind;
  AsyncResource.bind = function(fn, type, ...rest) {
    const marker = context.getStore();
    if (type !== 'StateRead' || !marker) return bind.call(this, fn, type, ...rest);
    record(marker, 'queued');
    return bind.call(this, async (...args) => {
      record(marker, 'admitted');
      if (marker.includes('-holder-')) {
        const deadline = Date.now() + 25000;
        const release = join(directory, `${marker.split('-holder-')[0]}-release`);
        while (!existsSync(release)) {
          if (Date.now() > deadline) throw Error('Disposable state probe timed out');
          await new Promise(resolve => setTimeout(resolve, 25));
        }
      }
      return fn(...args);
    }, type, ...rest);
  };
}
