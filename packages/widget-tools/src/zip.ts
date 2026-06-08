import { inflateRawSync } from "node:zlib";

export interface ZipInputFile {
  path: string;
  data: Buffer;
}

export interface ZipEntry {
  path: string;
  data: Buffer;
  compressedSize: number;
  uncompressedSize: number;
  method: number;
}

const LOCAL_FILE_HEADER = 0x04034b50;
const CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const UTF8_FLAG = 1 << 11;
const STORE_METHOD = 0;
const DEFLATE_METHOD = 8;

const CRC_TABLE = new Uint32Array(256);
for (let index = 0; index < CRC_TABLE.length; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  CRC_TABLE[index] = value >>> 0;
}

export function createZip(files: ZipInputFile[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  const records: Array<{
    compressedSize: number;
    crc: number;
    localOffset: number;
    path: string;
    uncompressedSize: number;
  }> = [];
  let offset = 0;

  for (const file of files) {
    const path = normalizeZipPath(file.path);
    const name = Buffer.from(path, "utf8");
    const crc = crc32(file.data);
    const compressed = file.data;
    const local = Buffer.alloc(30);

    local.writeUInt32LE(LOCAL_FILE_HEADER, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8_FLAG, 6);
    local.writeUInt16LE(STORE_METHOD, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, name, compressed);
    records.push({
      compressedSize: compressed.length,
      crc,
      localOffset: offset,
      path,
      uncompressedSize: file.data.length
    });
    offset += local.length + name.length + compressed.length;
  }

  const centralOffset = offset;
  for (const record of records) {
    const name = Buffer.from(record.path, "utf8");
    const central = Buffer.alloc(46);

    central.writeUInt32LE(CENTRAL_DIRECTORY_HEADER, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(UTF8_FLAG, 8);
    central.writeUInt16LE(STORE_METHOD, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(record.crc, 16);
    central.writeUInt32LE(record.compressedSize, 20);
    central.writeUInt32LE(record.uncompressedSize, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(record.localOffset, 42);

    centralParts.push(central, name);
    offset += central.length + name.length;
  }

  const centralSize = offset - centralOffset;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END_OF_CENTRAL_DIRECTORY, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(records.length, 8);
  end.writeUInt16LE(records.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(centralOffset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, end]);
}

export function readZip(buffer: Buffer): ZipEntry[] {
  const eocdOffset = findEndOfCentralDirectory(buffer);
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const centralOffset = buffer.readUInt32LE(eocdOffset + 16);
  const entries: ZipEntry[] = [];
  let cursor = centralOffset;

  for (let index = 0; index < entryCount; index += 1) {
    if (buffer.readUInt32LE(cursor) !== CENTRAL_DIRECTORY_HEADER) {
      throw new Error("zip central directory is invalid");
    }

    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const fileNameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const path = buffer.toString("utf8", cursor + 46, cursor + 46 + fileNameLength);

    if (!path.endsWith("/")) {
      entries.push(readLocalEntry(buffer, {
        compressedSize,
        localOffset,
        method,
        path,
        uncompressedSize
      }));
    }

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return entries;
}

export function zipEntryNames(buffer: Buffer): string[] {
  return readZip(buffer).map((entry) => entry.path);
}

function readLocalEntry(
  buffer: Buffer,
  metadata: {
    compressedSize: number;
    localOffset: number;
    method: number;
    path: string;
    uncompressedSize: number;
  }
): ZipEntry {
  const { compressedSize, localOffset, method, path, uncompressedSize } = metadata;
  if (buffer.readUInt32LE(localOffset) !== LOCAL_FILE_HEADER) {
    throw new Error(`zip local file header is invalid: ${path}`);
  }

  const fileNameLength = buffer.readUInt16LE(localOffset + 26);
  const extraLength = buffer.readUInt16LE(localOffset + 28);
  const dataStart = localOffset + 30 + fileNameLength + extraLength;
  const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
  const data = method === STORE_METHOD
    ? Buffer.from(compressed)
    : method === DEFLATE_METHOD
      ? inflateRawSync(compressed)
      : unsupportedMethod(method, path);

  if (data.length !== uncompressedSize) {
    throw new Error(`zip entry size mismatch: ${path}`);
  }

  return { path, data, compressedSize, uncompressedSize, method };
}

function unsupportedMethod(method: number, path: string): never {
  throw new Error(`unsupported zip compression method ${method}: ${path}`);
}

function findEndOfCentralDirectory(buffer: Buffer): number {
  const minOffset = Math.max(0, buffer.length - 0xffff - 22);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY) return offset;
  }
  throw new Error("zip end of central directory was not found");
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function normalizeZipPath(path: string): string {
  const normalized = path.replaceAll("\\", "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("../") || normalized === "..") {
    throw new Error(`unsafe zip entry path: ${path}`);
  }
  return normalized;
}
