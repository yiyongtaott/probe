import core from './src/worker-core.js';
import day from './frontend/src/assets/daylight.png';
import night from './frontend/src/assets/twilight.png';
import { Buffer } from 'node:buffer';

export default {
  ...core,
  fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path === '/map-light' || path === '/map-dark') {
      const image = Buffer.from(path === '/map-light' ? day : night).toString('base64');
      env = { ...env, gameImage:'data:image/png;base64,' + image };
    }
    return core.fetch(request, env, ctx);
  }
};
export { PresenceRoom } from './src/presence.js';
