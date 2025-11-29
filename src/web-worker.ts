/**
 * Web Worker wrapper for stream SHA256 hashing
 * Allows offloading hash computation to a background thread
 */

interface WorkerResponse {
    id: string;
    type: "result" | "error" | "progress";
    data?: any;
    error?: string;
}

interface HashOptions {
    onProgress?: (progress: { loaded: number; total: number }) => void;
}

export class WebWorkerSha256 {
    private worker: Worker;
    private nextId = 0;
    private instanceId: string;
    private pendingPromises = new Map<
        string,
        {
            resolve: (value: any) => void;
            reject: (error: any) => void;
        }
    >();

    constructor() {
        // 生成唯一的实例ID
        this.instanceId = `worker_${Date.now()}_${Math.random()
            .toString(36)
            .substr(2, 9)}`;

        // 创建 Web Worker
        // 在 Vite 中使用 ?worker 后缀
        this.worker = new Worker(
            new URL("./worker.ts?worker", import.meta.url),
            {
                type: "module",
            }
        );

        // 监听 Worker 消息
        this.worker.addEventListener("message", this.handleMessage.bind(this));
        this.worker.addEventListener("error", this.handleError.bind(this));
    }

    private generateId(): string {
        return `${this.instanceId}_calc_${++this.nextId}_${Date.now()}`;
    }

    private handleMessage(event: MessageEvent<WorkerResponse>): void {
        const { id, type, data, error } = event.data;
        const promise = this.pendingPromises.get(id);

        if (!promise) {
            console.warn("Received message for unknown request:", id);
            return;
        }

        this.pendingPromises.delete(id);

        if (type === "error") {
            promise.reject(new Error(error));
        } else {
            promise.resolve(data);
        }
    }

    private handleError(event: ErrorEvent): void {
        console.error("Web Worker error:", event);
        // 拒绝所有待处理的 Promise
        for (const [id, promise] of this.pendingPromises) {
            promise.reject(new Error(`Worker error: ${event.message}`));
        }
        this.pendingPromises.clear();
    }

    private sendMessage(message: any): Promise<any> {
        return new Promise((resolve, reject) => {
            const id = this.generateId();
            this.pendingPromises.set(id, { resolve, reject });
            this.worker.postMessage({
                ...message,
                id,
                instanceId: this.instanceId,
            });

            // 设置超时
            setTimeout(() => {
                if (this.pendingPromises.has(id)) {
                    this.pendingPromises.delete(id);
                    reject(new Error("Worker request timeout"));
                }
            }, 300000); // 5分钟超时
        });
    }

    /**
     * 计算 ReadableStream 的 SHA256 哈希
     */
    async hashStream(stream: ReadableStream<Uint8Array>): Promise<string> {
        const result = await this.sendMessage({
            type: "hash",
            data: { stream },
        });
        return result.hash;
    }

    /**
     * 初始化增量哈希计算器
     */
    async initCalculator(): Promise<string> {
        const calculatorId = this.generateId();
        await this.sendMessage({
            type: "init",
            data: { calculatorId },
        });
        return calculatorId;
    }

    /**
     * 更新哈希计算器
     */
    async updateCalculator(
        calculatorId: string,
        chunk: Uint8Array
    ): Promise<void> {
        await this.sendMessage({
            type: "update",
            data: { calculatorId, chunk },
        });
    }

    /**
     * 获取最终哈希值
     */
    async digestCalculator(calculatorId: string): Promise<string> {
        const result = await this.sendMessage({
            type: "digest",
            data: { calculatorId },
        });
        return result.hash;
    }

    /**
     * 重置计算器
     */
    async resetCalculator(calculatorId: string): Promise<void> {
        await this.sendMessage({
            type: "reset",
            data: { calculatorId },
        });
    }

    /**
     * 处理文件并计算哈希，支持进度回调
     */
    async hashFile(file: File, options?: HashOptions): Promise<string> {
        const calculatorId = await this.initCalculator();
        const chunkSize = 1024 * 1024; // 1MB chunks
        let loaded = 0;

        try {
            for (let offset = 0; offset < file.size; offset += chunkSize) {
                const chunk = file.slice(offset, offset + chunkSize);
                const arrayBuffer = await chunk.arrayBuffer();
                const uint8Array = new Uint8Array(arrayBuffer);

                await this.updateCalculator(calculatorId, uint8Array);
                loaded += uint8Array.length;

                if (options?.onProgress) {
                    options.onProgress({ loaded, total: file.size });
                }
            }

            return await this.digestCalculator(calculatorId);
        } catch (error) {
            await this.resetCalculator(calculatorId);
            throw error;
        }
    }

    /**
     * 销毁 Worker
     */
    destroy(): void {
        this.worker.terminate();
        // 拒绝所有待处理的 Promise
        for (const [id, promise] of this.pendingPromises) {
            promise.reject(new Error("Worker destroyed"));
        }
        this.pendingPromises.clear();
    }
}

/**
 * 便捷函数：创建 Worker 实例并计算流哈希
 */
export async function hashStreamWithWorker(
    stream: ReadableStream<Uint8Array>
): Promise<string> {
    const worker = new WebWorkerSha256();
    try {
        return await worker.hashStream(stream);
    } finally {
        worker.destroy();
    }
}

/**
 * 便捷函数：创建 Worker 实例并计算文件哈希
 */
export async function hashFileWithWorker(
    file: File,
    options?: HashOptions
): Promise<string> {
    const worker = new WebWorkerSha256();
    try {
        return await worker.hashFile(file, options);
    } finally {
        worker.destroy();
    }
}

/**
 * 便捷函数：增量计算文件哈希（手动控制）
 */
export async function createIncrementalHashWorker(): Promise<WebWorkerSha256> {
    return new WebWorkerSha256();
}
