import { inflateRawSync } from "node:zlib";

/**
 * Checks an uploaded zip container (.docx, .xlsx) BEFORE any zip library opens it, so a
 * zip bomb can't exhaust memory. Sizes declared in the zip can lie, so every entry is
 * actually inflated with zlib's maxOutputLength cap: what is counted is what the data
 * really expands to, and inflation stops as soon as the budget is exceeded.
 */

export type ZipLimits = {
  /** Size of the file itself. */
  maxBytes: number;
  /** Sum of every entry once decompressed. */
  maxUncompressedBytes: number;
  maxEntries: number;
};

export type ZipLimitReason =
  | "empty"
  | "too_big"
  | "not_zip"
  | "corrupt"
  | "too_many_entries"
  | "too_large_uncompressed"
  | "unsupported";

export class ZipLimitError extends Error {
  constructor(readonly reason: ZipLimitReason) {
    super(`Zip container rejected: ${reason}`);
  }
}

export type ZipEntry = { name: string; uncompressedBytes: number };

const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_ENTRY_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

function findEndOfCentralDirectory(buffer: Buffer): number {
  // Last 22 bytes + up to 64 KB of comment
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 22 - 0xffff); offset--) {
    if (buffer.readUInt32LE(offset) === EOCD_SIGNATURE) return offset;
  }
  return -1;
}

/** Real decompressed size of one entry, never inflating more than `budget` bytes. */
function inflatedSize(buffer: Buffer, localHeaderOffset: number, method: number, compressedSize: number, budget: number): number {
  if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== LOCAL_HEADER_SIGNATURE) {
    throw new ZipLimitError("corrupt");
  }
  const dataStart = localHeaderOffset + 30 + buffer.readUInt16LE(localHeaderOffset + 26) + buffer.readUInt16LE(localHeaderOffset + 28);
  const dataEnd = dataStart + compressedSize;
  if (dataEnd > buffer.length) throw new ZipLimitError("corrupt");

  if (method === METHOD_STORED) {
    if (compressedSize > budget) throw new ZipLimitError("too_large_uncompressed");
    return compressedSize;
  }
  if (method !== METHOD_DEFLATE) throw new ZipLimitError("unsupported");

  try {
    return inflateRawSync(buffer.subarray(dataStart, dataEnd), { maxOutputLength: Math.max(1, budget) }).length;
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw new ZipLimitError("too_large_uncompressed");
    throw new ZipLimitError("corrupt");
  }
}

export function inspectZipContainer(buffer: Buffer, limits: ZipLimits): ZipEntry[] {
  if (buffer.length === 0) throw new ZipLimitError("empty");
  if (buffer.length > limits.maxBytes) throw new ZipLimitError("too_big");
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== LOCAL_HEADER_SIGNATURE) throw new ZipLimitError("not_zip");

  const eocd = findEndOfCentralDirectory(buffer);
  if (eocd === -1) throw new ZipLimitError("corrupt");

  const entryCount = buffer.readUInt16LE(eocd + 10);
  const directoryOffset = buffer.readUInt32LE(eocd + 16);
  // Zip64 markers: never needed for the documents this app accepts
  if (entryCount === 0xffff || directoryOffset === 0xffffffff) throw new ZipLimitError("too_large_uncompressed");
  if (entryCount > limits.maxEntries) throw new ZipLimitError("too_many_entries");

  const entries: ZipEntry[] = [];
  let offset = directoryOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < entryCount; i++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_ENTRY_SIGNATURE) {
      throw new ZipLimitError("corrupt");
    }
    const flags = buffer.readUInt16LE(offset + 8);
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const declaredSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");

    if (flags & 0x1) throw new ZipLimitError("unsupported"); // encrypted entry
    if (compressedSize === 0xffffffff || declaredSize === 0xffffffff) throw new ZipLimitError("too_large_uncompressed");

    // Cheap check on the declared size first, then the real one
    if (totalUncompressed + declaredSize > limits.maxUncompressedBytes) throw new ZipLimitError("too_large_uncompressed");
    const size = inflatedSize(buffer, localHeaderOffset, method, compressedSize, limits.maxUncompressedBytes - totalUncompressed);
    totalUncompressed += size;
    if (totalUncompressed > limits.maxUncompressedBytes) throw new ZipLimitError("too_large_uncompressed");

    entries.push({ name, uncompressedBytes: size });
    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}
