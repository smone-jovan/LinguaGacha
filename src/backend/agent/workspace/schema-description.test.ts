import { Type, type TSchema } from "typebox";
import { describe, expect, it } from "vitest";

import { TRANSLATION_PROMPT_SLICE_SCHEMA } from "../../../domain/prompt";
import { SOURCE_INSPECTION_SCHEMA } from "../../../shared/project-file-changes";
import { check_typescript } from "../../../test/typescript-fixture";
import { AGENT_WORKSPACE_FILE_SCHEMAS, AGENT_WORKSPACE_FP_SCHEMA } from "./schema";
import { create_schema_renderer } from "./schema-description";

const CJK_RE = /[\u4E00-\u9FFF]/u;

describe("工作区 Schema 说明", () => {
  it("拒绝无法表达的校验约束，避免生成比运行时更宽松的说明", () => {
    const schema = Type.String({ format: "email" });
    expect(() => create_schema_renderer(new Map([[schema, "Email"]])).declarations()).toThrow(
      /format/u,
    );
  });

  it("保留字段、枚举、联合分支和数值约束", () => {
    const schema = Type.Object(
      {
        id: Type.Integer({ minimum: 1 }),
        mode: Type.Enum(["read", "write"]),
        box: Type.Tuple([Type.Number(), Type.Number()]),
        text: Type.Optional(Type.String({ minLength: 2, maxLength: 8, pattern: "^[a-z]+$" })),
        value: Type.Union([
          Type.Null(),
          Type.Object(
            {
              kind: Type.Literal("number"),
              amount: Type.Number({ exclusiveMinimum: 0, maximum: 10 }),
            },
            { additionalProperties: false },
          ),
        ]),
      },
      { additionalProperties: false, minProperties: 3, description: "至少提交一个修改字段。" },
    );
    const declaration = create_schema_renderer(new Map([[schema, "Update"]])).declarations();
    for (const expected of [
      "type Update =",
      "id: number",
      'mode: ("read" | "write")',
      "box: [number, number]",
      "text?: string",
      "value: (\n    | null",
      'kind: "number"',
      "最少字段数: 3",
      "最短字符数: 2",
      "最长字符数: 8",
      '字符串格式: "^[a-z]+$"',
      "大于: 0",
      "最大值: 10",
      "至少提交一个修改字段",
    ])
      expect(declaration).toContain(expected);
    expect(declaration).not.toContain("[key: string]");
    check_typescript([declaration]);
  });

  it("递归本地定义只生成一次命名类型，未登记或同名冲突的定义显式失败", () => {
    const tree = Type.Cyclic(
      { Tree: Type.Object({ children: Type.Array(Type.Ref("Tree")) }) },
      "Tree",
    );
    const record = Type.Object({ root: tree, list: Type.Array(tree) });
    const declaration = create_schema_renderer(new Map([[record, "Record"]])).declarations();
    expect(declaration.match(/type Tree =/gu)).toHaveLength(1);
    expect(declaration).toContain("root: Tree");
    expect(declaration).toContain("children: Array<Tree>");
    check_typescript([declaration]);
    expect(() => create_schema_renderer(new Map()).render(tree)).toThrow(/Unresolved/u);
    const other = Type.Cyclic({ Tree: Type.Array(Type.Ref("Tree")) }, "Tree");
    expect(() => create_schema_renderer(new Map([[Type.Object({ tree, other }), "Pair"]]))).toThrow(
      /Conflicting/u,
    );
  });

  it("引用命名结构并保留开放对象的字段约束，正文不能终止生成注释", () => {
    const entry = Type.Object(
      { id: Type.String({ description: "文本 */ 后续" }) },
      { additionalProperties: true },
    );
    const records = {
      type: "object",
      patternProperties: { "^.*$": { type: "array", items: entry } },
    } satisfies TSchema;
    const renderer = create_schema_renderer(
      new Map<TSchema, string>([
        [entry, "Entry"],
        [records, "Entries"],
      ]),
    );
    expect(renderer.render(entry)).toBe("Entry");
    const declaration = renderer.declarations();
    expect(declaration).toContain("[key: string]: Array<Entry>");
    expect(declaration).toContain("id: string;\n  [key: string]: unknown");
    expect(declaration).toContain("文本 *\\/ 后续");
  });

  it("英文模式翻译全部约束、内置 Schema 说明且保持文件名不断行与零中文输出", () => {
    const schema = Type.Object(
      {
        id: Type.Integer({ minimum: 1 }),
        count: Type.Number({ exclusiveMinimum: 0, maximum: 10 }),
        tags: Type.Array(Type.String({ minLength: 2, maxLength: 8, pattern: "^[a-z]+$" }), {
          minItems: 1,
          maxItems: 5,
          uniqueItems: true,
        }),
        mode: Type.Optional(Type.String({ default: "auto" })),
        target: AGENT_WORKSPACE_FILE_SCHEMAS.deletes.properties.file_path,
      },
      { additionalProperties: false, minProperties: 2 },
    );
    const standard = create_schema_renderer(
      new Map<TSchema, string>([
        [schema, "Sample"],
        [AGENT_WORKSPACE_FP_SCHEMA, "Fingerprint"],
        [SOURCE_INSPECTION_SCHEMA, "Inspection"],
        [TRANSLATION_PROMPT_SLICE_SCHEMA, "PromptSlice"],
      ]),
      { language: "en" },
    ).declarations();
    for (const expected of [
      "/** Objects accept declared fields only. Objects with index signatures allow additional fields whose values must match the index signature type. */",
      "integer",
      "min: 1",
      "gt: 0",
      "max: 10",
      "minItems: 1",
      "maxItems: 5",
      "minLength: 2",
      "maxLength: 8",
      "minProperties: 2",
      'pattern: "^[a-z]+$"',
      'default: "auto"',
      "uniqueItems: true",
      "Target asset, copied from `files` in `project_meta.json`.",
    ]) {
      expect(standard).toContain(expected);
    }
    expect(standard).not.toMatch(CJK_RE);
    check_typescript([standard]);

    const compact = create_schema_renderer(new Map([[schema, "CompactSample"]]), {
      compact: true,
      language: "en",
    }).declarations();
    for (const expected of [
      "integer; ≥1",
      ">0; ≤10",
      "items≥1; items≤5; unique items",
      'length≥2; length≤8; pattern "^[a-z]+$"',
      'default "auto"',
      "fields≥2",
      "Target asset, copied from `files` in `project_meta.json`.; length≥1",
    ]) {
      expect(compact).toContain(expected);
    }
    expect(compact).not.toMatch(CJK_RE);
    check_typescript([compact]);
  });
});
