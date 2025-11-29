import { WebWorkerSha256 } from "../src/web-worker.js";

/**
 * 测试多个文件并行计算哈希
 */
async function testParallelHashing(): Promise<void> {
    console.log("🧪 开始并行哈希计算测试...\n");

    // 创建模拟文件数据
    const createMockFile = (name: string, size: number): File => {
        const data = new Uint8Array(size);
        // 填充一些确定性数据，确保每次运行结果一致
        for (let i = 0; i < size; i++) {
            data[i] = (i + name.charCodeAt(0)) % 256;
        }

        return new File([data], name, { type: "application/octet-stream" });
    };

    // 创建测试文件
    const files = [
        createMockFile("file1.dat", 1024 * 1024), // 1MB
        createMockFile("file2.dat", 2 * 1024 * 1024), // 2MB
        createMockFile("file3.dat", 512 * 1024), // 512KB
        createMockFile("file4.dat", 3 * 1024 * 1024), // 3MB
    ];

    console.log(`📁 创建了 ${files.length} 个测试文件`);
    files.forEach((file) => {
        console.log(
            `   - ${file.name}: ${(file.size / 1024 / 1024).toFixed(2)}MB`
        );
    });

    // 测试1：顺序计算（基准测试）
    console.log("\n📊 测试1：顺序计算");
    const startSequential = performance.now();

    const sequentialResults: Array<{
        name: string;
        hash: string;
        duration: number;
    }> = [];

    for (const file of files) {
        const worker = new WebWorkerSha256();
        const start = performance.now();

        try {
            const hash = await worker.hashFile(file);
            const duration = performance.now() - start;
            sequentialResults.push({
                name: file.name,
                hash: hash.substring(0, 16) + "...",
                duration,
            });
            console.log(
                `   ✅ ${file.name}: ${hash.substring(
                    0,
                    16
                )}... (${duration.toFixed(2)}ms)`
            );
        } finally {
            worker.destroy();
        }
    }

    const sequentialTotal = performance.now() - startSequential;
    console.log(`   ⏱️  总耗时: ${sequentialTotal.toFixed(2)}ms`);

    // 测试2：并行计算
    console.log("\n📊 测试2：并行计算");
    const startParallel = performance.now();

    const parallelPromises = files.map(async (file) => {
        const worker = new WebWorkerSha256();
        const start = performance.now();

        try {
            const hash = await worker.hashFile(file);
            const duration = performance.now() - start;
            return {
                name: file.name,
                hash: hash.substring(0, 16) + "...",
                duration,
            };
        } finally {
            worker.destroy();
        }
    });

    const parallelResults = await Promise.all(parallelPromises);
    const parallelTotal = performance.now() - startParallel;

    console.log("   结果:");
    parallelResults.forEach((result) => {
        console.log(
            `   ✅ ${result.name}: ${result.hash} (${result.duration.toFixed(
                2
            )}ms)`
        );
    });
    console.log(`   ⏱️  总耗时: ${parallelTotal.toFixed(2)}ms`);

    // 测试3：增量计算并行
    console.log("\n📊 测试3：增量计算并行");

    const incrementalWorkers = files.map(() => new WebWorkerSha256());
    const incrementalResults: Array<{
        name: string;
        hash: string;
        duration: number;
    }> = [];

    try {
        // 并行初始化
        const initPromises = incrementalWorkers.map(async (worker, index) => {
            const calculatorId = await worker.initCalculator();
            return { worker, calculatorId, file: files[index] };
        });

        const initializedWorkers = await Promise.all(initPromises);

        // 并行分块处理
        const chunkSize = 256 * 1024; // 256KB chunks
        const updatePromises = initializedWorkers.map(
            async ({ worker, calculatorId, file }) => {
                const start = performance.now();

                for (let offset = 0; offset < file.size; offset += chunkSize) {
                    const chunk = file.slice(offset, offset + chunkSize);
                    const arrayBuffer = await chunk.arrayBuffer();
                    const uint8Array = new Uint8Array(arrayBuffer);

                    await worker.updateCalculator(calculatorId, uint8Array);
                }

                const hash = await worker.digestCalculator(calculatorId);
                const duration = performance.now() - start;

                return {
                    name: file.name,
                    hash: hash.substring(0, 16) + "...",
                    duration,
                };
            }
        );

        const incrementalResults = await Promise.all(updatePromises);

        console.log("   结果:");
        incrementalResults.forEach((result) => {
            console.log(
                `   ✅ ${result.name}: ${
                    result.hash
                } (${result.duration.toFixed(2)}ms)`
            );
        });
    } finally {
        // 清理所有Worker
        incrementalWorkers.forEach((worker) => worker.destroy());
    }

    // 比较结果
    console.log("\n📈 性能对比");

    const speedup = sequentialTotal / parallelTotal;
    console.log(`   🚀 并行加速比: ${speedup.toFixed(2)}x`);
    console.log(`   📊 顺序总时间: ${sequentialTotal.toFixed(2)}ms`);
    console.log(`   ⚡ 并行总时间: ${parallelTotal.toFixed(2)}ms`);

    // 验证哈希一致性
    console.log("\n🔍 哈希一致性验证");

    // 只比较有结果的测试（过滤掉空数组）
    const validResults = [sequentialResults, parallelResults].filter(
        (results) => results.length > 0
    );

    if (incrementalResults.length > 0) {
        validResults.push(incrementalResults);
    }

    if (validResults.length < 2) {
        console.log("   ⚠️  没有足够的测试结果进行比较");
        return;
    }

    // 检查每个文件的哈希是否在所有测试方法中一致
    const fileCount = validResults[0].length;
    let allConsistent = true;

    for (let i = 0; i < fileCount; i++) {
        const expectedHash = validResults[0][i].hash;
        const fileName = validResults[0][i].name;

        for (const results of validResults) {
            const fileResult = results.find((r) => r.name === fileName);
            if (!fileResult || fileResult.hash !== expectedHash) {
                allConsistent = false;
                console.log(`   ❌ ${fileName} 哈希不一致:`);
                validResults.forEach((results, idx) => {
                    const result = results.find((r) => r.name === fileName);
                    console.log(
                        `      测试${idx + 1}: ${
                            result ? result.hash : "未找到"
                        }`
                    );
                });
                break;
            }
        }
        if (!allConsistent) break;
    }

    if (allConsistent) {
        console.log("   ✅ 所有计算方法对每个文件产生相同的哈希值");
    } else {
        console.log("   ❌ 哈希值不一致，可能存在并发问题");
    }

    console.log("\n🎉 并行哈希计算测试完成！");
}

// 导出测试函数
export { testParallelHashing };

// 如果直接运行此文件
if (import.meta.url === `file://${process.argv[1]}`) {
    testParallelHashing().catch(console.error);
}
