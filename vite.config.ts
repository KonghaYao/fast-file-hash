import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
    root: "test", // 设置测试目录为根目录
    publicDir: "../public", // 如果有公共资源
    server: {
        port: 3000,
        open: true, // 自动打开浏览器
    },
    worker: {
        format: "es", // 使用 ES 模块格式
    },
    build: {
        outDir: "../dist",
        rollupOptions: {
            input: {
                main: resolve(__dirname, "test/index.html"),
            },
        },
    },
    resolve: {
        alias: {
            "fast-file-hash": resolve(__dirname, "src"),
        },
    },
});
