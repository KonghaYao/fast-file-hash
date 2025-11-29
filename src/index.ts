import { createSHA256 } from "hash-wasm";

// 导出 Web Worker 相关功能
export {
    WebWorkerSha256,
    hashStreamWithWorker,
    hashFileWithWorker,
    createIncrementalHashWorker,
} from "./web-worker.js";
export { streamSha256, StreamSha256Calculator } from "./stream.js";
