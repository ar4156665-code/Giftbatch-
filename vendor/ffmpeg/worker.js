const CORE_URL =
  "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js";

const FFMessageType = {
  LOAD: "LOAD",
  EXEC: "EXEC",
  WRITE_FILE: "WRITE_FILE",
  READ_FILE: "READ_FILE",
  DELETE_FILE: "DELETE_FILE",
  RENAME: "RENAME",
  CREATE_DIR: "CREATE_DIR",
  LIST_DIR: "LIST_DIR",
  DELETE_DIR: "DELETE_DIR",
  ERROR: "ERROR",
  DOWNLOAD: "DOWNLOAD",
  PROGRESS: "PROGRESS",
  LOG: "LOG",
  MOUNT: "MOUNT",
  UNMOUNT: "UNMOUNT"
};

const ERROR_UNKNOWN_MESSAGE_TYPE = new Error("unknown message type");
const ERROR_NOT_LOADED = new Error(
  "ffmpeg is not loaded, call `await ffmpeg.load()` first"
);
const ERROR_IMPORT_FAILURE = new Error("failed to import ffmpeg-core.js");

let ffmpeg;

const runFilesystemOperation = (stage, operation) => {
  try {
    return operation();
  } catch (error) {
    const message = error?.message || String(error);
    const stack = error?.stack || "(unavailable)";
    throw new Error(
      `Operation: ${stage}\nError: ${message}\nStack:\n${stack}`,
      { cause: error }
    );
  }
};

const load = async ({
  coreURL: _coreURL,
  wasmURL: _wasmURL,
  workerURL: _workerURL
}) => {
  const first = !ffmpeg;

  try {
    if (!_coreURL) _coreURL = CORE_URL;
    importScripts(_coreURL);
  } catch {
    if (!_coreURL) _coreURL = CORE_URL.replace("/umd/", "/esm/");
    self.createFFmpegCore = (await import(_coreURL)).default;
    if (!self.createFFmpegCore) throw ERROR_IMPORT_FAILURE;
  }

  const coreURL = _coreURL;
  const wasmURL = _wasmURL ? _wasmURL : _coreURL.replace(/.js$/g, ".wasm");
  const workerURL = _workerURL
    ? _workerURL
    : _coreURL.replace(/.js$/g, ".worker.js");

  ffmpeg = await self.createFFmpegCore({
    mainScriptUrlOrBlob: `${coreURL}#${btoa(
      JSON.stringify({ wasmURL, workerURL })
    )}`
  });
  ffmpeg.setLogger(data =>
    self.postMessage({ type: FFMessageType.LOG, data })
  );
  ffmpeg.setProgress(data =>
    self.postMessage({
      type: FFMessageType.PROGRESS,
      data
    })
  );
  return first;
};

const exec = ({ args, timeout = -1 }) => {
  ffmpeg.setTimeout(timeout);
  ffmpeg.exec(...args);
  const ret = ffmpeg.ret;
  ffmpeg.reset();
  return ret;
};

const writeFile = ({ path, data }) => {
  runFilesystemOperation(`FS.writeFile("${path}")`, () =>
    ffmpeg.FS.writeFile(path, data)
  );
  return true;
};

const readFile = ({ path, encoding }) =>
  runFilesystemOperation(`FS.readFile("${path}")`, () =>
    ffmpeg.FS.readFile(path, { encoding })
  );

const deleteFile = ({ path }) => {
  runFilesystemOperation(`FS.unlink("${path}")`, () => ffmpeg.FS.unlink(path));
  return true;
};

const rename = ({ oldPath, newPath }) => {
  runFilesystemOperation(`FS.rename("${oldPath}" -> "${newPath}")`, () =>
    ffmpeg.FS.rename(oldPath, newPath)
  );
  return true;
};

const createDir = ({ path }) => {
  runFilesystemOperation(`FS.mkdir("${path}")`, () => ffmpeg.FS.mkdir(path));
  return true;
};

const listDir = ({ path }) => {
  const names = runFilesystemOperation(`FS.readdir("${path}")`, () =>
    ffmpeg.FS.readdir(path)
  );
  const nodes = [];
  for (const name of names) {
    const entryPath = `${path}/${name}`;
    const stat = runFilesystemOperation(`FS.stat("${entryPath}")`, () =>
      ffmpeg.FS.stat(entryPath)
    );
    const isDir = runFilesystemOperation(`FS.isDir("${entryPath}")`, () =>
      ffmpeg.FS.isDir(stat.mode)
    );
    nodes.push({ name, isDir });
  }
  return nodes;
};

const deleteDir = ({ path }) => {
  runFilesystemOperation(`FS.rmdir("${path}")`, () => ffmpeg.FS.rmdir(path));
  return true;
};

const mount = ({ fsType, options, mountPoint }) => {
  const fs = ffmpeg.FS.filesystems[fsType];
  if (!fs) return false;
  runFilesystemOperation(`FS.mount("${mountPoint}")`, () =>
    ffmpeg.FS.mount(fs, options, mountPoint)
  );
  return true;
};

const unmount = ({ mountPoint }) => {
  runFilesystemOperation(`FS.unmount("${mountPoint}")`, () =>
    ffmpeg.FS.unmount(mountPoint)
  );
  return true;
};

self.onmessage = async ({ data: { id, type, data: _data } }) => {
  const trans = [];
  let data;
  try {
    if (type !== FFMessageType.LOAD && !ffmpeg) throw ERROR_NOT_LOADED;

    switch (type) {
      case FFMessageType.LOAD:
        data = await load(_data);
        break;
      case FFMessageType.EXEC:
        data = exec(_data);
        break;
      case FFMessageType.WRITE_FILE:
        data = writeFile(_data);
        break;
      case FFMessageType.READ_FILE:
        data = readFile(_data);
        break;
      case FFMessageType.DELETE_FILE:
        data = deleteFile(_data);
        break;
      case FFMessageType.RENAME:
        data = rename(_data);
        break;
      case FFMessageType.CREATE_DIR:
        data = createDir(_data);
        break;
      case FFMessageType.LIST_DIR:
        data = listDir(_data);
        break;
      case FFMessageType.DELETE_DIR:
        data = deleteDir(_data);
        break;
      case FFMessageType.MOUNT:
        data = mount(_data);
        break;
      case FFMessageType.UNMOUNT:
        data = unmount(_data);
        break;
      default:
        throw ERROR_UNKNOWN_MESSAGE_TYPE;
    }
  } catch (e) {
    const message = e?.message || String(e);
    const stack = e?.stack || "(unavailable)";
    self.postMessage({
      id,
      type: FFMessageType.ERROR,
      data: `${message}\nWorker stack:\n${stack}`
    });
    return;
  }
  if (data instanceof Uint8Array) trans.push(data.buffer);
  self.postMessage({ id, type, data }, trans);
};
