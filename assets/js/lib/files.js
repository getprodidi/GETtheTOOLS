// Reading files from the browser: drop events, folder drops and file contents.

/**
 * Files from a drop event. When folders are dropped their contents are listed recursively and
 * each File gets a `_path` such as "photos/2024/cat.jpg". Must be called synchronously in the
 * drop handler, before the event's data transfer expires.
 */
export async function filesFromDataTransfer(dataTransfer, { limit = 500 } = {}) {
  const items = [...(dataTransfer?.items || [])];
  const entries = items.map((item) => (item.webkitGetAsEntry ? item.webkitGetAsEntry() : null));
  if (!entries.length || entries.some((entry) => !entry)) {
    return [...(dataTransfer?.files || [])].slice(0, limit);
  }

  const files = [];
  const readEntries = (reader) => new Promise((resolve, reject) => reader.readEntries(resolve, reject));
  const readFile = (entry) => new Promise((resolve, reject) => entry.file(resolve, reject));

  async function walk(entry, path) {
    if (files.length >= limit) return;
    if (entry.isDirectory) {
      const reader = entry.createReader();
      let batch;
      do {
        batch = await readEntries(reader);
        for (const child of batch) await walk(child, `${path}${entry.name}/`);
      } while (batch.length && files.length < limit);
    } else {
      const file = await readFile(entry);
      Object.defineProperty(file, '_path', { value: path + file.name });
      files.push(file);
    }
  }

  for (const entry of entries) {
    if (files.length >= limit) break;
    await walk(entry, '');
  }
  return files;
}

/** Path of a file inside a dropped or picked folder, or just its name. */
export const filePath = (file) => file._path || file.webkitRelativePath || file.name;

export const readText = (file) => file.text();
export const readBuffer = (file) => file.arrayBuffer();

export function readDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
