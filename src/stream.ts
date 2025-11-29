import { createSHA256 } from "hash-wasm";

/**
 * Calculate SHA256 hash of a ReadableStream using hash-wasm for true streaming
 *
 * This function processes the stream incrementally without loading all data into memory,
 * making it suitable for large files.
 *
 * @param stream - The ReadableStream containing Uint8Array chunks to hash
 * @returns Promise<string> - Hex-encoded SHA256 hash (64 characters)
 * @throws {Error} If stream reading fails or hash computation fails
 *
 * @example
 * ```typescript
 * const response = await fetch('large-file.zip');
 * const hash = await streamSha256(response.body);
 * console.log('SHA256:', hash);
 * ```
 */
export async function streamSha256(
    stream: ReadableStream<Uint8Array>
): Promise<string> {
    const reader = stream.getReader();
    const sha256 = await createSHA256();

    try {
        // Initialize the hash
        sha256.init();

        // Process stream chunks incrementally
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            // Update hash with current chunk
            sha256.update(value);
        }

        // Get final hash
        return sha256.digest();
    } finally {
        reader.releaseLock();
    }
}

/**
 * Stream-based SHA256 calculator using hash-wasm for true incremental hashing
 * No memory accumulation - processes data incrementally
 */
export class StreamSha256Calculator {
    private sha256: any = null;
    private initialized = false;

    /**
     * Initialize the calculator (called automatically on first update if not done manually)
     */
    async init(): Promise<void> {
        if (!this.sha256) {
            this.sha256 = await createSHA256();
        }
        this.sha256.init();
        this.initialized = true;
    }

    /**
     * Add a chunk of data to the hash calculation
     */
    async update(chunk: Uint8Array): Promise<void> {
        if (!this.initialized) {
            await this.init();
        }
        this.sha256.update(chunk);
    }

    /**
     * Finalize and compute the SHA256 hash
     */
    digest(): string {
        if (!this.initialized) {
            throw new Error(
                "Calculator not initialized. Call init() or update() first."
            );
        }
        const result = this.sha256.digest();
        this.initialized = false; // Reset for potential reuse
        return result;
    }

    /**
     * Reset the calculator for reuse
     */
    reset(): void {
        this.initialized = false;
    }
}

/**
 * Convenience function using the streaming calculator
 * Provides the same functionality as streamSha256 but with more control
 */
export async function streamSha256Incremental(
    stream: ReadableStream<Uint8Array>
): Promise<string> {
    const calculator = new StreamSha256Calculator();
    const reader = stream.getReader();

    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            await calculator.update(value);
        }

        return calculator.digest();
    } finally {
        reader.releaseLock();
    }
}
