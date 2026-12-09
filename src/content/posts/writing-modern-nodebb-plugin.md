---
title: 现在可以用现代技术栈来写 NodeBB 插件了！
published: 2026-12-09
pinned: false
description: 现在可以结合 Rolldown、ESM、TypeScript 来编写 NodeBB 插件了！
tags: [NodeBB, 插件, NodeJS, TypeScript, Rolldown, 教程]
category: 教程
author: 德二吹风机
draft: false
---

各位好喵。此前，NodeBB 插件一直是使用 CommonJS 格式的，尽管 TypeScript 的确支持 CJS，但由于这个 CJS 过于反人类（），基本上已经被 ES Module 替代了。

但是 CJS 和 ESM 之间一直存在无法互操作的问题，不过在 Node.js 22.12+ 以后就可以同步 `require(esm)`，同时 NodeBB 也在努力重构底层，向 ESM 转变，NodeBB 4.12.0 就支持了 ESM 插件。

有了 ESM 支持，咱们就可以使用现代技术栈来编写插件了，~~也许现在开论坛的都选择自己 vibe 一个论坛框架了，很少有人用 NodeBB 了（？）~~，所以咱希望 AI Agents 也可以看到，少写点 CJS 插件吧（）。

## 创建项目

先通过 pnpm （或其他包管理器）初始化一个项目：

```bash
pnpm init
```

### package.json

随后配置 `package.json`。先选择一个构建产物的目录，我一般用 `build/`，所以添加 `"main": "./build/index.js"`，示例添加：

```json
{
  "main": "./build/index.js",
  "files": [
    // 假设 templates 目录为自定义页面 public 为客户端源码
    "build",
    "public",
    "templates",
    "plugin.json",
    "README.md",
    "LICENSE"
  ],
  "type": "module",
  "engines": {
    // 可选
    "node": ">=22.12.0"
  },
  "nbbpm": {
    "compatibility": "^4.12.0"
  }
}
```

然后添加 dev 依赖，必须依赖：`rolldown`、`typescript`、`@types/node`，有需要也可以添加 oxc：`oxfmt`、`oxlint`，看情况添加其他类型包，运行时依赖等：

```bash
pnpm add -D rolldown typescript @types/node
# 可选
pnpm add -D oxfmt oxlint
```

最后可以添加一些常用的脚本：

```json
{
  "scripts": {
    "dev": "rolldown -c rolldown.config.ts --watch",
    "build": "rolldown -c rolldown.config.ts && tsc --noEmit",
    "typecheck": "tsc --noEmit",
    // 安装了 oxc 时
    "lint": "oxlint lib public rolldown.config.ts", // 假设 lib 目录为服务端源码 public 为客户端源码
    "fmt": "oxfmt",
    "fmt:check": "oxfmt --check"
  }
}
```

完成后的 `package.json` 示例：

```json
{
  "name": "nodebb-plugin-test",
  "version": "0.0.0",
  "type": "module",
  "main": "./build/index.js",
  "files": ["build", "public", "templates", "plugin.json", "README.md", "LICENSE"],
  "scripts": {
    "dev": "rolldown -c rolldown.config.ts --watch",
    "build": "rolldown -c rolldown.config.ts && tsc --noEmit",
    "typecheck": "tsc --noEmit",
    "lint": "oxlint lib public rolldown.config.ts",
    "fmt": "oxfmt",
    "fmt:check": "oxfmt --check"
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "oxfmt": "^0.80.0",
    "oxlint": "^1.95.0",
    "rolldown": "^1.3.4",
    "typescript": "^7.0.2"
  },
  "engines": {
    "node": ">=22.12.0"
  },
  "nbbpm": {
    "compatibility": "^4.12.0"
  }
}
```

### plugin.json

`plugin.json` 的配置与其他插件并无太大差别，示例：

```json
{
  "id": "nodebb-plugin-test",
  "name": "test",
  "description": "test.",
  "hooks": [
    ... // 如 { "hook": "static:app.load", "method": "init" }
  ],
  "templates": "templates", // 如果有自定义页面
  "scss": ["public/scss/style.scss"], // 如果有自定义 scss/css
  "languages": "public/languages" // 如果有 i18n
}
```

如果你的自定义页面有客户端脚本的话可以用一个很 tricky 的方法，不用注册 `filter:script.load` hook 即可自动按需加载脚本：

```json
{
  "modules": {
    "../admin/[模板路径 tpl_url].js": "build/[如 admin].js", // ACP 页面
    "../client/[模板路径 tpl_url].js": "build/[如 client].js" // 普通页面
  }
}
```

原理是 ajaxify 在切换页面时会按模板名自动导入脚本，如 ACP 页面查找 `build/public/src/admin/`，普通页面查找 `build/public/src/client/`，所以咱们可以让 WebPack 将构建产物打包到 `build/public/src/[admin|client]` 中，利用这个逻辑自动加载。

NodeBB 构建时会自动读取 `modules` 映射并链接模块到目录中，链接模块的根目录是 `build/public/src/modules/`，所以前缀包含 `../` 就可以编译到 `build/public/src/[admin|client]` 中，正好被 ajaxify 自动加载！

注：前端入口需导出 `export function init()`，因为 ajaxify 会自动调用。

### TypeScript 与 Rolldown

TypeScript 7 的 tsconfig.json 示例：

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"], // 看情况选择 lib，如写客户端脚本，需要包含 DOM
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "verbatimModuleSyntax": true, // 纯类型导入
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true
  },
  "include": ["lib", "public/**/*.ts", "rolldown.config.ts", "test"], // 假设 lib 目录为服务端源码 public 为客户端源码 test 为单元测试
  "exclude": ["node_modules", "build"]
}
```

配置 `rolldown.config.ts` 时需要注意，一般需要 define 多个配置用于客户端与服务端脚本：

```ts
import { defineConfig } from "rolldown";

export default defineConfig([
  { // 服务端
    input: "lib/index.ts",
    platform: "node",
    external: [...], // 如果有运行时依赖
    output: { file: "build/index.js", format: "es", sourcemap: true }
  },
  { // 客户端/浏览器
    input: "public/client.ts", // 示例名称
    platform: "browser",
    external: ["translator", ...], // 将 NodeBB 运行时提供的模块排除
    output: { file: "build/client.js", format: "es", sourcemap: true }
  }
]);
```

因为 NodeBB 通过同步 `require(esm)` 加载 ESM 模块，所以服务端脚本中不能使用顶层 `await`（大概没人这么使用吧？）。

然后如果需要构建自定义页面的客户端脚本，就必须每个页面入口单独一个 build 配置，构建自包含的单文件，不能有任何共享 chunk，NodeBB 会单独链接每个模块，所以无法解析共享 chunk 的路径。

## 编写脚本

### 服务端脚本

NodeBB 通过 `globalThis.nodebb.require` 暴露内核模块，但是目前没有可用的 NodeBB TS 类型，所以还是要靠自己定义类型再导入模块，如：

```ts
export interface NodeBBHost {
  require(name: string): unknown;
}

const host = (globalThis as typeof globalThis & { nodebb?: NodeBBHost }).nodebb;

// 然后通过 host.require() 导入模块
```

可以通过统一封装在编译期约束所有宿主 API。

`hooks` 方法可以直接通过 ESM 命名导出暴露，如 `init`：

```ts
export async function init(...) {
  ...
}
```

### 客户端脚本

一般通过 `d.ts` 定义全局对象和运行时模块的类型声明，放在 `tsconfig.json` `include` 范围内，如 `public/nodebb.d.ts`，示例：

```ts
/* I18n */
declare module "translator" {
  export function translate(text: string): Promise<string>;
}
```

## 测试与发布插件

一般插件不怎么需要单元测试，需要也是使用 `node:test`，不需要 vitest 那样大动干戈（）。

如果编写了单元测试可以使用 `tsx --test` 运行。在 `package.json` 添加：

```json
{
  "scripts": {
    "test": "tsx --test test/*.test.ts" // 如果单测在 test/ 目录
  },
  "devDependencies": {
    "tsx": "^4.23.15"
  }
}
```

因为 TypeScript 7 移除了旧的 `ts.transpileModule` API，且 `lib/` 直接依赖 `globalThis.nodebb.require` 和相对路径 ESM 导入很难做隔离 mock。

所以测试辅助器可以直接调用 `rolldown({ input, external: () => true })` 生成临时隔离模块再配合 `node:vm` 注入 mock 依赖。还要注意预定义导出槽位再执行，避免循环依赖下命名空间捕获为空。

然后就是发布了，发布前需要：

- 插件目录使用 `npm link` 建立全局链接。
- 在 NodeBB 目录使用 `npm link <plugin-name>` 链接插件。
- 在 NodeBB 目录执行 `./nodebb activate <plugin-name>` 启用插件（或者手动在 ACP 启用）。
- NodeBB 目录执行 `./nodebb build` 构建。
- 最后使用 `./nodebb dev` 调试运行，着重验证插件逻辑、自定义页面与 I18n 是否正常，并完成类型检查与 lint。

最后执行 `pnpm build`，再使用 `npm pack --dry-run` 检查打包的文件，最后 `pnpm publish` 插件，大功告成！

## 结束

> 请编写一个好的 NodeBB 插件。
