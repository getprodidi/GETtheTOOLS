// ZIP archives through the bundled fflate library.
import { importVendor } from './vendor.js';

let fflatePromise = null;

async function getFflate() {
  fflatePromise ??= importVendor('fflate.mjs').catch((err) => {
    fflatePromise = null;
    throw err;
  });
  return fflatePromise;
}

const toBytes = async (data) => {
  if (data instanceof Uint8Array) return data;
  if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  return new TextEncoder().encode(String(data));
};

/**
 * Builds a ZIP in memory. entries: [{ path, data }] where data is a Blob, string or Uint8Array.
 * level runs from 0 (store, no compression) to 9 (maximum).
 */
export async function createZip(entries, { level = 6 } = {}) {
  const { zip } = await getFflate();
  const files = {};
  for (const entry of entries) files[entry.path] = await toBytes(entry.data);
  return new Promise((resolve, reject) => {
    zip(files, { level }, (err, zipped) => (err ? reject(err) : resolve(new Blob([zipped], { type: 'application/zip' }))));
  });
}

/** Lists the files inside a ZIP. Returns [{ name, data: Uint8Array }], folders excluded. */
export async function readZip(file) {
  const { unzipSync } = await getFflate();
  let entries;
  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new Error(`${file.name} could not be read as a ZIP archive.`);
  }
  return Object.entries(entries)
    .filter(([name]) => !name.endsWith('/'))
    .map(([name, data]) => ({ name, data }));
}
