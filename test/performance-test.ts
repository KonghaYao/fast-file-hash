import { streamSha256, StreamSha256Calculator } from "../src/index.js";

/**
 * Generate a ReadableStream with specified size containing random-like data
 * @param sizeInBytes - Size of data to generate
 * @param chunkSize - Size of each chunk in bytes (default: 64KB)
 */
function createLargeTestStream(
    sizeInBytes: number,
    chunkSize: number = 64 * 1024
): ReadableStream<Uint8Array> {
    let bytesGenerated = 0;
    let chunkIndex = 0;

    return new ReadableStream({
        pull(controller) {
            if (bytesGenerated >= sizeInBytes) {
                controller.close();
                return;
            }

            const remainingBytes = sizeInBytes - bytesGenerated;
            const currentChunkSize = Math.min(chunkSize, remainingBytes);

            // Generate deterministic "random" data based on chunk index
            // This ensures consistent results across runs
            const chunk = new Uint8Array(currentChunkSize);
            for (let i = 0; i < currentChunkSize; i++) {
                chunk[i] = (chunkIndex + i) % 256;
            }

            controller.enqueue(chunk);
            bytesGenerated += currentChunkSize;
            chunkIndex++;

            // Log progress for large files
            if (sizeInBytes >= 100 * 1024 * 1024) {
                // 100MB+
                const progress = ((bytesGenerated / sizeInBytes) * 100).toFixed(
                    1
                );
                console.log(
                    `Generated: ${progress}% (${(
                        bytesGenerated /
                        1024 /
                        1024
                    ).toFixed(1)}MB)`
                );
            }
        },
    });
}

/**
 * Test performance of streamSha256 function
 */
async function testStreamSha256Performance(sizeInBytes: number): Promise<{
    hash: string;
    duration: number;
    throughput: number;
    memoryUsage: NodeJS.MemoryUsage;
}> {
    console.log(
        `\n=== Testing streamSha256 with ${(
            sizeInBytes /
            1024 /
            1024 /
            1024
        ).toFixed(2)}GB data ===`
    );

    const stream = createLargeTestStream(sizeInBytes);
    const startTime = performance.now();
    const startMemory = process.memoryUsage();

    const hash = await streamSha256(stream);

    const endTime = performance.now();
    const endMemory = process.memoryUsage();
    const duration = endTime - startTime;
    const throughput = sizeInBytes / duration / 1024 / 1024; // MB/s

    return {
        hash,
        duration,
        throughput,
        memoryUsage: {
            rss: endMemory.rss - startMemory.rss,
            heapUsed: endMemory.heapUsed - startMemory.heapUsed,
            heapTotal: endMemory.heapTotal - startMemory.heapTotal,
            external: endMemory.external - startMemory.external,
            arrayBuffers: endMemory.arrayBuffers - startMemory.arrayBuffers,
        },
    };
}

/**
 * Test performance of StreamSha256Calculator class
 */
async function testCalculatorPerformance(sizeInBytes: number): Promise<{
    hash: string;
    duration: number;
    throughput: number;
    memoryUsage: NodeJS.MemoryUsage;
}> {
    console.log(
        `\n=== Testing StreamSha256Calculator with ${(
            sizeInBytes /
            1024 /
            1024 /
            1024
        ).toFixed(2)}GB data ===`
    );

    const calculator = new StreamSha256Calculator();
    const stream = createLargeTestStream(sizeInBytes);
    const reader = stream.getReader();

    const startTime = performance.now();
    const startMemory = process.memoryUsage();

    await calculator.init();

    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            await calculator.update(value);
        }

        const hash = calculator.digest();

        const endTime = performance.now();
        const endMemory = process.memoryUsage();
        const duration = endTime - startTime;
        const throughput = sizeInBytes / duration / 1024 / 1024; // MB/s

        return {
            hash,
            duration,
            throughput,
            memoryUsage: {
                rss: endMemory.rss - startMemory.rss,
                heapUsed: endMemory.heapUsed - startMemory.heapUsed,
                heapTotal: endMemory.heapTotal - startMemory.heapTotal,
                external: endMemory.external - startMemory.external,
                arrayBuffers: endMemory.arrayBuffers - startMemory.arrayBuffers,
            },
        };
    } finally {
        reader.releaseLock();
    }
}

/**
 * Format memory usage for display
 */
function formatMemoryUsage(memoryUsage: NodeJS.MemoryUsage): string {
    const formatBytes = (bytes: number): string => {
        const units = ["B", "KB", "MB", "GB"];
        let value = bytes;
        let unitIndex = 0;

        while (value >= 1024 && unitIndex < units.length - 1) {
            value /= 1024;
            unitIndex++;
        }

        return `${value.toFixed(2)}${units[unitIndex]}`;
    };

    return `RSS: ${formatBytes(memoryUsage.rss)}, Heap: ${formatBytes(
        memoryUsage.heapUsed
    )}, External: ${formatBytes(memoryUsage.external)}`;
}

/**
 * Run comprehensive performance tests
 */
async function runPerformanceTests(): Promise<void> {
    console.log("🚀 Starting Fast File Hash Performance Tests\n");

    // Test sizes - can be controlled via environment variable
    const testSizes =
        process.env.TEST_SIZE === "1GB"
            ? [1024 * 1024 * 1024] // 1GB test
            : [
                  10 * 1024 * 1024, // 10MB (default)
                  // 100 * 1024 * 1024,       // 100MB
                  // 500 * 1024 * 1024,       // 500MB
              ];

    for (const size of testSizes) {
        try {
            // Test streamSha256 function
            const streamResult = await testStreamSha256Performance(size);
            console.log(`✅ streamSha256 Result:`);
            console.log(`   Hash: ${streamResult.hash.substring(0, 16)}...`);
            console.log(`   Duration: ${streamResult.duration.toFixed(2)}ms`);
            console.log(
                `   Throughput: ${streamResult.throughput.toFixed(2)} MB/s`
            );
            console.log(
                `   Memory Delta: ${formatMemoryUsage(
                    streamResult.memoryUsage
                )}`
            );

            // Test StreamSha256Calculator class
            const calculatorResult = await testCalculatorPerformance(size);
            console.log(`✅ StreamSha256Calculator Result:`);
            console.log(
                `   Hash: ${calculatorResult.hash.substring(0, 16)}...`
            );
            console.log(
                `   Duration: ${calculatorResult.duration.toFixed(2)}ms`
            );
            console.log(
                `   Throughput: ${calculatorResult.throughput.toFixed(2)} MB/s`
            );
            console.log(
                `   Memory Delta: ${formatMemoryUsage(
                    calculatorResult.memoryUsage
                )}`
            );

            // Verify hashes match
            if (streamResult.hash === calculatorResult.hash) {
                console.log(`✅ Hashes match!\n`);
            } else {
                console.log(`❌ Hashes don't match!\n`);
            }
        } catch (error) {
            console.error(
                `❌ Test failed for ${(size / 1024 / 1024 / 1024).toFixed(
                    2
                )}GB:`,
                error
            );
        }
    }

    console.log("🏁 Performance tests completed!");
}

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    runPerformanceTests().catch(console.error);
}

export {
    runPerformanceTests,
    createLargeTestStream,
    testStreamSha256Performance,
    testCalculatorPerformance,
};
