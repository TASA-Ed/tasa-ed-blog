import { createNodeEngine } from "@mermanjs/node";
import { fromHtml } from "hast-util-from-html";
import { h } from "hastscript";
import { visit } from "unist-util-visit";

import {
  DIAGRAM_CONTAINER,
  DIAGRAM_WRAPPER,
  MERMAID_CONTAINER,
  MERMAID_ERROR,
  MERMAID_FALLBACK_CODE,
  MERMAID_SVG_DARK,
  MERMAID_SVG_LIGHT,
  MERMAID_WRAPPER,
} from "./utils/diagramConstants.js";
import { extractText } from "./utils/extractText.js";

const engine = await createNodeEngine();

/**
 * 移除 SVG 内联 style 中的 max-width 限制，
 * 使图表能根据容器宽度自适应缩放
 */
function removeSvgMaxWidth(svg) {
  return svg.replace(/(<svg[^>]*style="[^"]*?)max-width:\s*[^;]+;?/, "$1");
}

function buildMermaidSvgs(mermaidCode, themeConfig, diagramIndex) {
  const lightSvg = engine.renderSvgSync(mermaidCode, {
    optionsJson: JSON.stringify({
      version: 3,
      theme: { preset: themeConfig.lightTheme },
      svg: {
        diagram_id: `mermaid-${diagramIndex}-light`,
        pipeline: "parity",
      },
    }),
  });
  const darkSvg = engine.renderSvgSync(mermaidCode, {
    optionsJson: JSON.stringify({
      version: 3,
      theme: { preset: themeConfig.darkTheme },
      svg: {
        diagram_id: `mermaid-${diagramIndex}-dark`,
        pipeline: "parity",
      },
    }),
  });

  return {
    lightSvg: removeSvgMaxWidth(lightSvg),
    darkSvg: removeSvgMaxWidth(darkSvg),
  };
}

/**
 * @param {object} [options] - 配置选项
 * @param {string} [options.lightTheme] - 亮色主题名
 * @param {string} [options.darkTheme] - 暗色主题名
 */
export function rehypeMermaid(options = {}) {
  const themeConfig = {
    lightTheme: options.lightTheme || "editor-light",
    darkTheme: options.darkTheme || "editor-dark",
  };

  return (tree) => {
    let diagramIndex = 0;

    visit(tree, "element", (node) => {
      if (node.tagName !== "div" || !node.properties?.className?.includes("mermaid-container")) {
        return;
      }

      // 优先使用 data-mermaid-code 属性，为空时从子节点文本提取（MDX 兼容）
      let mermaidCode = node.properties["data-mermaid-code"] || "";
      if (!mermaidCode) {
        mermaidCode = extractText(node).trim();
      }

      let lightSvg;
      let darkSvg;
      try {
        ({ lightSvg, darkSvg } = buildMermaidSvgs(mermaidCode, themeConfig, diagramIndex));
        diagramIndex += 1;
      } catch (e) {
        const preview =
          mermaidCode.length > 200 ? `${mermaidCode.slice(0, 200)}…[truncated]` : mermaidCode;
        if (process.env.NODE_ENV === "development") {
          console.error("[rehype-mermaid] Render failed:", e, preview);
        } else {
          console.error(
            "[rehype-mermaid] Render failed:",
            e instanceof Error ? e.message : String(e),
          );
        }
        node.properties = {
          class: `${DIAGRAM_CONTAINER} ${MERMAID_CONTAINER}`,
        };
        node.children = [
          h("div", { class: MERMAID_ERROR }, [
            h("p", {}, "Mermaid 图表渲染失败，请检查图表语法是否正确"),
            h("pre", { class: MERMAID_FALLBACK_CODE }, mermaidCode),
          ]),
        ];
        return;
      }

      // 解析为 HAST 元素，兼容 Markdown 和不支持 raw 节点的 MDX 管线。
      node.properties = { class: `${DIAGRAM_CONTAINER} ${MERMAID_CONTAINER}` };
      const lightChildren = fromHtml(lightSvg, { fragment: true }).children;
      const darkChildren = fromHtml(darkSvg, { fragment: true }).children;
      node.children = [
        h("div", { class: `${DIAGRAM_WRAPPER} ${MERMAID_WRAPPER}` }, [
          h("div", { class: MERMAID_SVG_LIGHT }, lightChildren),
          h("div", { class: MERMAID_SVG_DARK }, darkChildren),
        ]),
      ];
    });
  };
}
