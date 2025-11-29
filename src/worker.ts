import { streamSha256, StreamSha256Calculator } from "./stream.js";

interface WorkerMessage {
    id: string;
    type: "hash" | "init" | "update" | "digest" | "reset";
    data?: any;
    instanceId?: string; // Worker实例ID
}

interface WorkerResponse {
    id: string;
    type: "result" | "error" | "progress";
    data?: any;
    error?: string;
}

// Web Worker 中的计算器实例映射，按实例隔离
const calculatorsByInstance = new Map<
    string,
    Map<string, StreamSha256Calculator>
>();

/**
 * 获取或创建指定实例的计算器Map
 */
function getInstanceCalculators(
    instanceId: string
): Map<string, StreamSha256Calculator> {
    if (!calculatorsByInstance.has(instanceId)) {
        calculatorsByInstance.set(instanceId, new Map());
    }
    return calculatorsByInstance.get(instanceId)!;
}

self.addEventListener("message", async (event: MessageEvent<WorkerMessage>) => {
    const { id, type, data, instanceId } = event.data;

    try {
        switch (type) {
            case "hash": {
                // 直接计算流式哈希
                const hash = await streamSha256(data.stream);
                self.postMessage({
                    id,
                    type: "result",
                    data: { hash },
                } as WorkerResponse);
                break;
            }

            case "init": {
                // 初始化增量计算器
                const calculatorId = data.calculatorId;
                const calculator = new StreamSha256Calculator();
                await calculator.init();
                const instanceCalculators = getInstanceCalculators(instanceId!);
                instanceCalculators.set(calculatorId, calculator);

                self.postMessage({
                    id,
                    type: "result",
                    data: { initialized: true },
                } as WorkerResponse);
                break;
            }

            case "update": {
                // 更新计算器数据
                const calculatorId = data.calculatorId;
                const instanceCalculators = getInstanceCalculators(instanceId!);
                const calculator = instanceCalculators.get(calculatorId);
                if (!calculator) {
                    throw new Error(
                        `Calculator with id ${calculatorId} not found`
                    );
                }

                await calculator.update(data.chunk);

                self.postMessage({
                    id,
                    type: "result",
                    data: { updated: true },
                } as WorkerResponse);
                break;
            }

            case "digest": {
                // 获取最终哈希
                const calculatorId = data.calculatorId;
                const instanceCalculators = getInstanceCalculators(instanceId!);
                const calculator = instanceCalculators.get(calculatorId);
                if (!calculator) {
                    throw new Error(
                        `Calculator with id ${calculatorId} not found`
                    );
                }

                const hash = calculator.digest();

                // 清理计算器
                instanceCalculators.delete(calculatorId);

                self.postMessage({
                    id,
                    type: "result",
                    data: { hash },
                } as WorkerResponse);
                break;
            }

            case "reset": {
                // 重置计算器
                const calculatorId = data.calculatorId;
                const instanceCalculators = getInstanceCalculators(instanceId!);
                const calculator = instanceCalculators.get(calculatorId);
                if (calculator) {
                    calculator.reset();
                }

                self.postMessage({
                    id,
                    type: "result",
                    data: { reset: true },
                } as WorkerResponse);
                break;
            }

            default:
                throw new Error(`Unknown message type: ${type}`);
        }
    } catch (error) {
        self.postMessage({
            id,
            type: "error",
            error: error instanceof Error ? error.message : String(error),
        } as WorkerResponse);
    }
});
