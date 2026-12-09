import type { TranslationPromptLanguage } from "../../../domain/app-language";
import { SEARCH_TIMEOUT_MS } from "../../../domain/search";
import { create_schema_renderer } from "../workspace/schema-description";
import { SEARCH_INPUT_SCHEMA } from "./schema";

/** 按模板语言生成工作区搜索契约，输入声明从宿主校验 Schema 生成。 */
export function format_search_description(language: TranslationPromptLanguage = "zh"): string {
  const renderer = create_schema_renderer(new Map(), { language });
  const lines =
    language === "en"
      ? [
          "### Web Search: `@lg/search`",
          "",
          '- Import with `import { search } from "@lg/search"` and pass a non-empty `query`. Use `fetch` to read known URLs.',
          `- Search uses the user-selected provider. Throws on missing API key, network failure, or timeout exceeding ${SEARCH_TIMEOUT_MS / 1000} seconds.`,
          "- HTTP errors also return the raw body. Inspect both `status` and `body` to interpret results.",
        ]
      : [
          "### 网页搜索：`@lg/search`",
          "",
          '- 用 `import { search } from "@lg/search"` 导入，传入非空的 `query`。读取已知网址用 `fetch`。',
          `- 搜索使用用户选定的供应商。缺少密钥、网络失败或超过 ${SEARCH_TIMEOUT_MS / 1000} 秒时抛错。`,
          "- HTTP 错误也会返回原始正文。结合 `status` 和 `body` 判断结果。",
        ];
  return [
    ...lines,
    "",
    "```ts",
    "declare module '@lg/search' {",
    `  export function search(input: ${renderer.render(SEARCH_INPUT_SCHEMA)}): Promise<Readonly<{`,
    "    status: number;",
    "    contentType: string;",
    "    body: string;",
    "  }>>;",
    "}",
    "```",
  ].join("\n");
}

/** 工作区直接提供搜索契约，输入声明从宿主校验 Schema 生成。 */
export const SEARCH_DESCRIPTION = format_search_description("zh");
