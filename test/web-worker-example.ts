import {
    WebWorkerSha256,
    hashStreamWithWorker,
    hashFileWithWorker,
    createIncrementalHashWorker,
} from "../src/web-worker.js";

/**
 * 示例：在 Web Worker 中计算文件哈希
 */
async function calculateFileHashWithWorker(file: File): Promise<void> {
    console.log("开始计算文件哈希（Web Worker）...");

    try {
        const hash = await hashFileWithWorker(file, {
            onProgress: (progress) => {
                const percent = (
                    (progress.loaded / progress.total) *
                    100
                ).toFixed(1);
                console.log(
                    `进度: ${percent}% (${progress.loaded} / ${progress.total} 字节)`
                );
            },
        });

        console.log("文件哈希计算完成:", hash);
    } catch (error) {
        console.error("计算失败:", error);
    }
}

/**
 * 示例：使用 WebWorkerSha256 类进行手动控制
 */
async function manualWorkerControl(file: File): Promise<void> {
    const worker = new WebWorkerSha256();

    try {
        console.log("初始化 Worker 计算器...");
        const calculatorId = await worker.initCalculator();

        console.log("开始分块处理文件...");
        const chunkSize = 1024 * 1024; // 1MB

        for (let offset = 0; offset < file.size; offset += chunkSize) {
            const chunk = file.slice(offset, offset + chunkSize);
            const arrayBuffer = await chunk.arrayBuffer();
            const uint8Array = new Uint8Array(arrayBuffer);

            await worker.updateCalculator(calculatorId, uint8Array);

            const progress = (
                ((offset + uint8Array.length) / file.size) *
                100
            ).toFixed(1);
            console.log(`已处理: ${progress}%`);
        }

        console.log("计算最终哈希...");
        const hash = await worker.digestCalculator(calculatorId);

        console.log("手动计算完成:", hash);
    } catch (error) {
        console.error("手动计算失败:", error);
    } finally {
        worker.destroy();
    }
}

/**
 * 示例：处理多个文件
 */
async function processMultipleFilesWithWorkers(files: File[]): Promise<void> {
    const results: Array<{ name: string; hash: string; size: number }> = [];

    console.log(`开始处理 ${files.length} 个文件...`);

    // 并发处理，但限制并发数量避免资源耗尽
    const concurrencyLimit = 3;
    const chunks = [];

    for (let i = 0; i < files.length; i += concurrencyLimit) {
        chunks.push(files.slice(i, i + concurrencyLimit));
    }

    for (const chunk of chunks) {
        const promises = chunk.map(async (file) => {
            try {
                const hash = await hashFileWithWorker(file);
                return { name: file.name, hash, size: file.size };
            } catch (error) {
                console.error(`处理文件 ${file.name} 失败:`, error);
                return null;
            }
        });

        const chunkResults = await Promise.all(promises);
        results.push(...chunkResults.filter((result) => result !== null));
    }

    console.log("批量处理完成:");
    results.forEach((result) => {
        console.log(`${result.name}: ${result.hash} (${result.size} bytes)`);
    });
}

/**
 * 示例：处理流数据
 */
async function processStreamWithWorker(): Promise<void> {
    // 创建一个示例流
    const stream = new ReadableStream({
        start(controller) {
            const data =
                "Hello, World! This is test data for streaming hash calculation.";
            const encoder = new TextEncoder();
            controller.enqueue(encoder.encode(data));
            controller.close();
        },
    });

    try {
        const hash = await hashStreamWithWorker(stream);
        console.log("流数据哈希:", hash);
    } catch (error) {
        console.error("流处理失败:", error);
    }
}

/**
 * 示例：增量哈希计算
 */
async function incrementalHashExample(): Promise<void> {
    const worker = await createIncrementalHashWorker();

    try {
        // 初始化
        const calculatorId = await worker.initCalculator();

        // 分批添加数据
        const chunks = [
            new TextEncoder().encode("First chunk"),
            new TextEncoder().encode("Second chunk"),
            new TextEncoder().encode("Third chunk"),
        ];

        for (const chunk of chunks) {
            await worker.updateCalculator(calculatorId, chunk);
            console.log(`添加了 ${chunk.length} 字节数据`);
        }

        // 计算最终哈希
        const hash = await worker.digestCalculator(calculatorId);
        console.log("增量哈希结果:", hash);
    } catch (error) {
        console.error("增量哈希失败:", error);
    } finally {
        worker.destroy();
    }
}

/**
 * 性能对比测试
 */
async function performanceComparison(file: File): Promise<void> {
    console.log("=== 性能对比测试 ===");

    // 测试直接计算
    console.time("直接计算");
    const directWorker = new WebWorkerSha256();
    try {
        const directHash = await directWorker.hashFile(file);
        console.timeEnd("直接计算");
        console.log("直接哈希:", directHash.substring(0, 16) + "...");
    } finally {
        directWorker.destroy();
    }

    // 测试便捷函数
    console.time("便捷函数");
    const convenientHash = await hashFileWithWorker(file);
    console.timeEnd("便捷函数");
    console.log("便捷哈希:", convenientHash.substring(0, 16) + "...");
}

// 导出示例函数供测试使用
export {
    calculateFileHashWithWorker,
    manualWorkerControl,
    processMultipleFilesWithWorkers,
    processStreamWithWorker,
    incrementalHashExample,
    performanceComparison,
};
