/**
 * Basit veri deposu.
 * - Node: server/cache altına diske yazar.
 * - Cloudflare Workers: FINHUB_KV bağlıysa kalıcı KV'ye, değilse belleğe yazar.
 */
const isWorker = typeof __FINHUB_WORKER__ !== 'undefined';

const PREFIX = 'finhub-cache/';
let fs = null;
let resolvePath = (key) => key;

if (!isWorker) {
  try {
    fs = (await import('node:fs')).default;
    const path = (await import('node:path')).default;
    const { fileURLToPath } = await import('node:url');
    const cacheDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cache');
    if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
    resolvePath = (key) => {
      const name = key.startsWith(PREFIX) ? key.slice(PREFIX.length) : key;
      return path.join(cacheDir, name);
    };
  } catch {
    fs = null;
  }
}

const mem = new Map();

function readMem(key) {
  const raw = mem.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function readJsonFile(key) {
  try {
    if (fs) {
      const fp = resolvePath(key);
      if (!fs.existsSync(fp)) return null;
      return JSON.parse(fs.readFileSync(fp, 'utf-8'));
    }
    const kv = globalThis.__FINHUB_KV;
    if (kv) {
      const val = await kv.get(key, 'json');
      if (val !== null && val !== undefined) return val;
    }
    return readMem(key);
  } catch {
    return readMem(key);
  }
}

export async function writeJsonFile(key, data) {
  const raw = JSON.stringify(data);
  mem.set(key, raw);
  try {
    if (fs) {
      const fp = resolvePath(key);
      const tmp = `${fp}.tmp`;
      fs.writeFileSync(tmp, raw, 'utf-8');
      fs.renameSync(tmp, fp);
      return true;
    }
    const kv = globalThis.__FINHUB_KV;
    if (kv) await kv.put(key, raw);
    return true;
  } catch {
    return false;
  }
}
