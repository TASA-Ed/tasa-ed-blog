import { randomBytes } from "node:crypto";

/**
 * 在每次构建 / dev 启动时生成唯一构建指纹，通过 `vite.define` 注入到
 * `__FIREFLY_BUILD_ID__`，用于客户端切页时检测站点是否已重新部署。
 */
export function createBuildFingerprint(): string {
  return `${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
}
