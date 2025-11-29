import { streamSha256, StreamSha256Calculator } from "../src/index.js";

/**
 * 示例：计算文件哈希
 */
async function calculateFileHash(file: File): Promise<string> {
    const hash = await streamSha256(file.stream());
    return hash;
}

/**
 * 示例：计算大文件的哈希（分块处理）
 */
async function calculateLargeFileHash(file: File): Promise<string> {
    const calculator = new StreamSha256Calculator();
    await calculator.init();

    const chunkSize = 1024 * 1024; // 1MB chunks
    let offset = 0;

    while (offset < file.size) {
        const chunk = file.slice(offset, offset + chunkSize);
        const arrayBuffer = await chunk.arrayBuffer();
        await calculator.update(new Uint8Array(arrayBuffer));
        offset += chunkSize;
    }

    return calculator.digest();
}

/**
 * 示例：验证文件完整性
 */
async function verifyFileIntegrity(
    file: File,
    expectedHash: string
): Promise<boolean> {
    const actualHash = await streamSha256(file.stream());
    return actualHash === expectedHash;
}

/**
 * 示例：批量处理多个文件
 */
async function processMultipleFiles(
    files: File[]
): Promise<Array<{ name: string; hash: string }>> {
    const results: Array<{ name: string; hash: string }> = [];

    for (const file of files) {
        const hash = await streamSha256(file.stream());
        results.push({ name: file.name, hash });
    }

    return results;
}

/**
 * 示例：进度回调
 */
async function calculateHashWithProgress(
    file: File,
    onProgress?: (progress: number) => void
): Promise<string> {
    const calculator = new StreamSha256Calculator();
    await calculator.init();

    const chunkSize = 1024 * 1024; // 1MB chunks
    let offset = 0;

    while (offset < file.size) {
        const chunk = file.slice(offset, offset + chunkSize);
        const arrayBuffer = await chunk.arrayBuffer();
        await calculator.update(new Uint8Array(arrayBuffer));

        offset += chunkSize;

        if (onProgress) {
            const progress = Math.min(offset / file.size, 1);
            onProgress(progress);
        }
    }

    return calculator.digest();
}

// 导出示例函数供测试使用
export {
    calculateFileHash,
    calculateLargeFileHash,
    verifyFileIntegrity,
    processMultipleFiles,
    calculateHashWithProgress,
};
