import { expect, it } from "vitest";
import { check_typescript } from "../../../test/typescript-fixture";
import { format_search_description, SEARCH_DESCRIPTION } from "./description";

it.each([
  { label: "zh", description: SEARCH_DESCRIPTION },
  { label: "en", description: format_search_description("en") },
] as const)("搜索声明可独立编译，仅接受查询并公开 HTTP 响应 ($label)", ({ label, description }) => {
  if (label === "en") expect(description).not.toMatch(/[\u4E00-\u9FFF]/u);
  const declaration = /```ts\n([\s\S]*?)\n```/u.exec(description)![1]!;
  check_typescript([
    `${declaration.replace("declare module '@lg/search'", "declare namespace Search")}
      const response = await Search.search({query: '查询'});
      const http: Readonly<{status:number; contentType:string; body:string}> = response;
      // @ts-expect-error 供应商只能由用户选择。
      Search.search({query: '查询', provider: 'deepseek'});
      // @ts-expect-error 供应商身份由宿主管理。
      response.provider;
      // @ts-expect-error URL 由宿主拥有。
      Search.search({query: '查询', url: 'https://example.com'});
      `,
  ]);
});
