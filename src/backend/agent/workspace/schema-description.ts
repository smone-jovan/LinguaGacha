import type { TSchema } from "typebox";

import type { TranslationPromptLanguage } from "../../../domain/app-language";
import { AGENT_IMAGE_DEFAULT_MAX_EDGE } from "../../../shared/agent-image";

/** system 工作区契约和工具声明共用生成器，约束只从原 Schema 读取。 */
export function create_schema_renderer(
  named_schemas: ReadonlyMap<TSchema, string>,
  options: Readonly<{ compact?: boolean; language?: TranslationPromptLanguage }> = {},
) {
  const language: TranslationPromptLanguage = options.language ?? "zh";
  const describe_schema = (schema: TSchema): string =>
    schema_comment(schema, options.compact === true, language);
  // 递归 Schema 的本地定义各生成一个命名类型，`$ref` 只输出类型名，自引用由此停止展开。
  const local_definitions = new Map<string, TSchema>();
  for (const schema of named_schemas.keys()) register_local_definitions(schema);
  const declared = [
    ...named_schemas,
    ...[...local_definitions].map(([name, schema]) => [schema, name] as const),
  ];
  return {
    render: render_schema,
    declarations: () =>
      [
        language === "en"
          ? "/** Objects accept declared fields only. Objects with index signatures allow additional fields whose values must match the index signature type. */"
          : "/** 对象仅接受声明字段。带索引签名的对象允许额外字段，字段值须符合索引签名类型。 */",
        ...declared.map(
          ([schema, name]) =>
            `${describe_schema(schema)}type ${name} = ${render_schema(schema, schema, false)};`,
        ),
      ].join("\n\n"),
  };

  /** 递归登记 `$defs` 提供的定义，同名定义内容不一致时显式失败。 */
  function register_local_definitions(schema: unknown): void {
    if (typeof schema !== "object" || schema === null) return;
    const defs = (schema as { $defs?: Record<string, TSchema> }).$defs ?? {};
    for (const [name, definition] of Object.entries(defs)) {
      const known = local_definitions.get(name);
      if (known !== undefined && JSON.stringify(known) !== JSON.stringify(definition))
        throw new Error(`Conflicting Workspace schema local definition: ${name}`);
      local_definitions.set(name, definition);
    }
    for (const child of Object.values(schema)) register_local_definitions(child);
  }

  /** 仅展开当前命名类型的定义，其余命名类型使用引用；新增 Schema 结构须同步支持。 */
  function render_schema(schema: TSchema, definition?: TSchema, annotate = true): string {
    const unsupported = Object.keys(schema).find((key) => !SUPPORTED_SCHEMA_KEYS.has(key));
    if (unsupported !== undefined)
      throw new Error(`Unsupported Agent Workspace schema keyword: ${unsupported}`);
    const named = named_schemas.get(schema);
    if (named !== undefined && definition !== schema) return named;
    const comment = annotate ? describe_schema(schema) : "";
    const value = schema as unknown as Record<string, unknown>;
    const ref = value.$ref;
    if (ref !== undefined) {
      // 未经命名 Schema 登记的引用没有对应声明，必须失败而不是输出悬空类型名。
      if (typeof ref !== "string" || !local_definitions.has(ref))
        throw new Error(
          `Unresolved Workspace schema reference: ${typeof ref === "string" ? ref : JSON.stringify(ref)}`,
        );
      return `${comment}${ref}`;
    }
    if (Array.isArray(value.enum))
      return `${comment}(${value.enum.map((entry) => JSON.stringify(entry)).join(" | ")})`;
    if ("const" in value) return `${comment}${JSON.stringify(value.const)}`;
    if (Array.isArray(value.anyOf)) {
      if (value.type !== undefined)
        throw new Error("Workspace schema compositions must use explicit complete branches.");
      const branches = value.anyOf.map((entry: TSchema) => render_schema(entry, definition));
      return branches.some((branch: string) => branch.includes("\n"))
        ? `${comment}(\n${branches.map((branch: string) => indent(`| ${branch}`)).join("\n")}\n)`
        : `${comment}(${branches.join(" | ")})`;
    }
    if (value.type === "string" || value.type === "boolean" || value.type === "null")
      return `${comment}${value.type}`;
    if (value.type === "number" || value.type === "integer") return `${comment}number`;
    if (value.type === "array") {
      // TypeBox 用固定 `items` 数组和 `additionalItems: false` 表示元组。
      if (Array.isArray(value.items)) {
        if (value.additionalItems !== false)
          throw new Error("Workspace tuple must reject additional items.");
        const items = value.items.map((item) => render_schema(item as TSchema, definition));
        return `${comment}[${items.join(", ")}]`;
      }
      return `${comment}Array<${render_schema(value.items as TSchema, definition)}>`;
    }
    if (value.type === "object") {
      const properties = (value.properties ?? {}) as Record<string, TSchema>;
      const required = new Set(Array.isArray(value.required) ? (value.required as string[]) : []);
      const fields = Object.entries(properties).map(
        ([name, property]) =>
          `${named_schemas.has(property) ? "" : describe_schema(property)}${render_property_name(name)}${required.has(name) ? "" : "?"}: ${render_schema(property, definition, false)}`,
      );
      const pattern = value.patternProperties as Record<string, TSchema> | undefined;
      if (pattern !== undefined) {
        const entries = Object.entries(pattern);
        // Type.Record(Type.String(), ...) 使用唯一的任意字符串键模式。
        if (entries.length !== 1 || entries[0]?.[0] !== "^.*$")
          throw new Error("Unsupported Workspace record key pattern.");
        fields.push(`[key: string]: ${render_schema(entries[0][1], definition)}`);
      }
      if (value.additionalProperties === true) fields.push("[key: string]: unknown");
      const object =
        fields.length === 0 ? "" : `{\n${fields.map((field) => indent(`${field};`)).join("\n")}\n}`;
      if (typeof value.additionalProperties === "object" && value.additionalProperties !== null) {
        // 索引约束与字段相交，避免可选字段的隐含 undefined 使声明自身无法编译。
        const additional = `Record<string, ${render_schema(value.additionalProperties as TSchema, definition)}>`;
        return `${comment}${object ? `(${object} & ${additional})` : additional}`;
      }
      return `${comment}${object || "Record<string, never>"}`;
    }
    throw new Error("Unsupported Agent Workspace schema in model description.");
  }
}

const SCHEMA_CONSTRAINTS = {
  zh: {
    minimum: "最小值",
    exclusiveMinimum: "大于",
    maximum: "最大值",
    minItems: "最少项数",
    maxItems: "最多项数",
    minLength: "最短字符数",
    maxLength: "最长字符数",
    minProperties: "最少字段数",
    pattern: "字符串格式",
    default: "省略时",
    uniqueItems: "元素唯一",
  },
  en: {
    minimum: "min",
    exclusiveMinimum: "gt",
    maximum: "max",
    minItems: "minItems",
    maxItems: "maxItems",
    minLength: "minLength",
    maxLength: "maxLength",
    minProperties: "minProperties",
    pattern: "pattern",
    default: "default",
    uniqueItems: "uniqueItems",
  },
} as const satisfies Record<TranslationPromptLanguage, Record<string, string>>;

/** 英文模板下映射运行时 TypeBox Schema 携带的中文说明，确保零中文泄露同时不改校验 Schema 实例。 */
const EN_SCHEMA_DESCRIPTIONS = new Map<string, string>([
  [
    "从当前快照原样复制对象指纹，提交时用它检查对象是否已变化。",
    "Copy the object fingerprint verbatim from the current snapshot; used at apply time to check whether the object has changed.",
  ],
  [
    "提供对象身份、指纹和至少一个待修改字段，省略的字段保留当前值。",
    "Provide the object identity, fingerprint, and at least one field to update; omitted fields keep their current values.",
  ],
  ["资产身份，用于关联工程条目", "Asset identity used to associate project items"],
  ["按工作区文件顺序排列", "Ordered by workspace file order"],
  [
    "-1 表示追加到末尾。非负值表示从 0 开始的插入位置，超出当前长度时追加到末尾。",
    "-1 appends to the end. A non-negative value specifies a 0-based insertion index; values beyond the current length append to the end.",
  ],
  ["当前在数组中的位置，从 0 开始。", "Current 0-based index in the array."],
  [
    "提供全部业务字段和排序位置，由宿主分配对象标识。",
    "Provide all business fields and sort position; the host assigns the object ID.",
  ],
  [
    "提供对象身份、指纹，以及至少一个业务字段或排序位置。省略的字段保留当前值。",
    "Provide the object identity, fingerprint, and at least one business field or sort position. Omitted fields keep their current values.",
  ],
  [
    "目标资产，从 `project_meta.json` 的 `files` 复制。",
    "Target asset, copied from `files` in `project_meta.json`.",
  ],
  [
    "新来源文件。使用本机绝对路径，或以 `uploads/`、`work/` 开头、相对工作区根目录的路径，扩展名须与 `file_path` 一致。",
    "New source file. Use a local absolute path or a workspace-relative path starting with `uploads/` or `work/`; the extension must match `file_path`.",
  ],
  [
    "`inherit`（格式支持时先按稳定身份精确保留已完成译文，再对其余未命中项按原文继承）或 `none`（清空旧译文重译）。",
    "`inherit` (when supported by the format, preserves finished translations by stable identity first, then inherits remaining unmatched items by source text) or `none` (clears old translations to retranslate).",
  ],
  [
    "用单个同格式新来源整包替换已有资产。",
    "Replace an existing asset as a whole using a single new source of the same format.",
  ],
  [
    "待加入的文件或文件夹。使用本机绝对路径，或以 `uploads/`、`work/` 开头、相对工作区根目录的路径。",
    "File or folder to add. Use a local absolute path or a workspace-relative path starting with `uploads/` or `work/`.",
  ],
  [
    '显式指定工程内相对路径（保留原扩展名），仅适用于单文件或 `kind: "game"` 游戏，普通文件夹不可填。',
    'Explicitly specify the project-relative path (preserving the original extension); only valid for single files or `kind: "game"` games, not regular folders.',
  ],
  [
    "从 `inspectSources` 结果的 `godot_packs` 复制。",
    "Copy from `godot_packs` in the `inspectSources` result.",
  ],
  [
    "用户确认的完整外部包顺序，包含该游戏当前的全部 `external_pcks`，每个包名一次。后面的包覆盖前面包中的同名资源。",
    "User-confirmed complete external pack order containing all current `external_pcks` of the game, each listed once. Later packs override same-named resources in earlier packs.",
  ],
  [
    "Godot 游戏有至少两个外部包时，提供用户确认的覆盖顺序。",
    "Provide the user-confirmed override order when a Godot game has at least two external packs.",
  ],
  [
    "`inherit` 用工程现有条目的已完成译文填充新条目，缺省为 `none`。",
    "`inherit` populates new items with finished translations from existing project items; defaults to `none`.",
  ],
  [
    "新增工程资产；省略 `file_path` 时采用 `inspectSources` 对该 `source_path` 返回的 `file_path`。",
    "Add new project asset(s); omitting `file_path` uses the `file_path` returned by `inspectSources` for that `source_path`.",
  ],
  ["新的资产路径，改变目录即为移动。", "New asset path; changing its directory moves the asset."],
  [
    "提供目标资产和至少一个 `new_file_path` 或 `sort`。",
    "Provide the target asset and at least one of `new_file_path` or `sort`.",
  ],
  ["传入的原始来源路径。", "Original source path passed in."],
  [
    "候选资产的物理来源路径，可单条传入 `files.creates`。",
    "Physical source path of the candidate asset, which can be passed individually to `files.creates`.",
  ],
  [
    "直接导入外层 `source_path` 时，此项对应的工程资产路径。",
    "Project asset path corresponding to this item when directly importing the outer `source_path`.",
  ],
  [
    "`file` 表示单文件，`game` 表示作为整体导入的游戏资产。",
    "`file` indicates a single file; `game` indicates a game asset imported as a whole.",
  ],
  [
    "按来源已确定的资产格式；为 `null` 时表示须在解析内容后确定具体格式。",
    "Asset format determined from the source; `null` indicates the specific format must be determined after parsing contents.",
  ],
  [
    "用户覆盖正文。null 使用当前内置模板，空字符串表示显式空正文。",
    "User override text. null uses the current built-in template, and an empty string means an explicit empty body.",
  ],
  [
    `图片最长边上限，默认 ${AGENT_IMAGE_DEFAULT_MAX_EDGE} 像素。保持比例，仅缩小超限图片。字节额度可能使实际尺寸更小。`,
    `Maximum longest edge in pixels (default ${AGENT_IMAGE_DEFAULT_MAX_EDGE}). Preserves aspect ratio and only shrinks oversized images. Byte budget may yield smaller dimensions.`,
  ],
]);

// 未支持的约束必须显式失败，避免模型声明静默丢失实际校验条件。
const SUPPORTED_SCHEMA_KEYS = new Set([
  "type",
  "const",
  "enum",
  "anyOf",
  "items",
  "additionalItems",
  "properties",
  "required",
  "additionalProperties",
  "patternProperties",
  "description",
  "$ref", // 输出本地定义的类型名
  "$defs", // 提供本地定义，不输出为记录字段
  "$id", // 本地定义自带的标识，类型名取自 `$defs` 键
  ...Object.keys(SCHEMA_CONSTRAINTS.zh),
]);

/** 默认说明按句换行；system 契约使用单行紧凑约束。 */
function schema_comment(
  schema: TSchema,
  compact: boolean,
  language: TranslationPromptLanguage,
): string {
  const value = schema as unknown as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof value.description === "string") {
    const description =
      language === "en"
        ? (EN_SCHEMA_DESCRIPTIONS.get(value.description) ?? value.description)
        : value.description;
    parts.push(
      ...description
        .split(/(?<=。)|(?<=\.)(?=\s|$)|\r?\n/u)
        .map((part) => part.trim())
        .filter(Boolean),
    );
  }
  if (value.type === "integer") parts.push(language === "en" ? "integer" : "整数");
  for (const [key, label] of Object.entries(SCHEMA_CONSTRAINTS[language])) {
    if (value[key] !== undefined)
      parts.push(
        compact
          ? compact_schema_constraint(key, value[key], language)
          : `${label}: ${JSON.stringify(value[key])}`,
      );
  }
  // 转义注释结束符，避免字段说明中的文本改变生成声明的语法。
  const lines = parts.map((part) => part.replaceAll("*/", "*\\/"));
  if (lines.length === 0) return "";
  if (compact) return `/** ${lines.join(language === "en" ? "; " : "；")} */\n`;
  return lines.length === 1
    ? `/** ${lines[0]} */\n`
    : `/**\n${lines.map((line) => ` * ${line}`).join("\n")}\n */\n`;
}

function compact_schema_constraint(
  key: string,
  value: unknown,
  language: TranslationPromptLanguage,
): string {
  const literal = JSON.stringify(value);
  if (key === "minimum") return `≥${literal}`;
  if (key === "exclusiveMinimum") return `>${literal}`;
  if (key === "maximum") return `≤${literal}`;
  if (key === "minItems") return `${language === "en" ? "items" : "项数"}≥${literal}`;
  if (key === "maxItems") return `${language === "en" ? "items" : "项数"}≤${literal}`;
  if (key === "minLength") return `${language === "en" ? "length" : "长度"}≥${literal}`;
  if (key === "maxLength") return `${language === "en" ? "length" : "长度"}≤${literal}`;
  if (key === "minProperties") return `${language === "en" ? "fields" : "字段数"}≥${literal}`;
  if (key === "pattern") return `${language === "en" ? "pattern" : "格式"} ${literal}`;
  if (key === "default") return `${language === "en" ? "default" : "默认"} ${literal}`;
  if (key === "uniqueItems") {
    if (language === "en") return value === true ? "unique items" : `uniqueItems: ${literal}`;
    return value === true ? "元素唯一" : `元素唯一: ${literal}`;
  }
  throw new Error(`Unsupported compact Workspace schema constraint: ${key}`);
}

/** 标识符键保持简洁，其余属性名使用 JSON 字符串语法。 */
function render_property_name(name: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/u.test(name) ? name : JSON.stringify(name);
}

/** 递归结果整体缩进，使字段、嵌套结构和注释共享层级。 */
function indent(value: string): string {
  return value
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
}
