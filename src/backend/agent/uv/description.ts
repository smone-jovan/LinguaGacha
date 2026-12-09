import app_package from "../../../../package.json";
import type { TranslationPromptLanguage } from "../../../domain/app-language";
import { DEFAULT_PYTHON_VERSION, UV_INDEXES } from "./runtime";

/** 模型可见的公共契约集中于此，私有绑定不属于包导出。 */
export function format_uv_typescript_api(language: TranslationPromptLanguage = "zh"): string {
  if (language === "en") {
    return `
interface UvApi {
  readonly directory: string; // Absolute path to the shared Python project, fixed by UV_PROJECT
  run(args: readonly string[]): Promise<void>; // Runs uv <args>; output goes to this tool's log, throws on non-zero exit
}
declare const uv: UvApi;
`.trim();
  }
  return `
interface UvApi {
  readonly directory: string; // 共享 Python 工程的绝对路径，由 UV_PROJECT 固定
  run(args: readonly string[]): Promise<void>; // 执行 uv <args>，输出写入本工具日志，非零退出抛错
}
declare const uv: UvApi;
`.trim();
}

/** 按模板语言生成 `workspace_run` 引入的 `@lg/uv` 使用说明。 */
export function format_uv_description(language: TranslationPromptLanguage = "zh"): string {
  const lines =
    language === "en"
      ? [
          "### Python: `@lg/uv`",
          "",
          `- **Usage**: Import \`uv\` from \`@lg/uv\` to run the bundled uv \`${app_package.bundledTools.uv}\`. Arguments are passed directly to uv without a shell and without reading stdin; programs run with the workspace root as \`cwd\`, and results are written to files for the script to read.`,
          `- **Sharing & Queueing**: \`uv.directory\` is a shared Python project across all projects (initialized with CPython ${DEFAULT_PYTHON_VERSION}; internet access is required when interpreters or dependencies are missing) that persists across restarts—changes affect all subsequent tasks. Runs sequentially within a script (one failure does not block subsequent calls), and write operations across scripts are queued automatically.`,
          "- **Dependency Management**: Manage dependencies with `add` / `remove`, inspect with `tree`, and execute with `run python <args>`; do not use `uv pip` (not recorded in manifest and lost on environment rebuild) or `uv init` (incompatible with fixed `UV_PROJECT`).",
          `- **Index & Recovery**: When no index flag is passed, selects PyPI or the China mirror \`${UV_INDEXES.mirror}\` by network egress region (project runs with \`--no-config\`, and \`uv.lock\` updates automatically when the default index changes); if configuration is corrupted, repair \`pyproject.toml\` under \`uv.directory\`.`,
        ]
      : [
          "### Python：`@lg/uv`",
          "",
          `- **调用方式**：从 \`@lg/uv\` 导入 \`uv\`，执行随附的 uv \`${app_package.bundledTools.uv}\`，参数直接传给 uv，不经过 shell 且不读取 stdin；程序以工作区根目录为 \`cwd\`，结果写入文件后由脚本读取。`,
          `- **共享与排队**：\`uv.directory\` 是所有工程共用的 Python 工程（初始声明 CPython ${DEFAULT_PYTHON_VERSION}，缺解释器或依赖时需联网），重启后保留，改动会影响后续全部任务，同一脚本内按顺序执行（单次失败不阻塞后续），跨脚本的写入操作自动排队。`,
          "- **依赖管理**：用 `add` / `remove` 管理依赖、`tree` 查看、`run python <args>` 运行，不要使用 `uv pip`（不写入声明，环境重建后丢失）或 `uv init`（不接受固定 `UV_PROJECT`）。",
          `- **源与恢复**：未传索引参数时，按网络出口地区选用 PyPI 或国内镜像 \`${UV_INDEXES.mirror}\`（工程以 \`--no-config\` 运行，默认源变化后自动更新 \`uv.lock\`）；配置损坏时修复 \`uv.directory\` 下的 \`pyproject.toml\`。`,
        ];
  return [...lines, "", "```ts", format_uv_typescript_api(language), "```"].join("\n");
}

/** `workspace_run` 描述引入的 `@lg/uv` 使用说明。 */
export const UV_DESCRIPTION = format_uv_description("zh");
