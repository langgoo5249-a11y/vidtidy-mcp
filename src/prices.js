// 参考价格（唯一维护点）：与 api.vidtidy.cn 开发者文档保持一致。
// 真正扣费由 VidTidy API 服务端决定，响应 cost 字段为准；这里只用于
// 工具描述里给用户确认费用时参考。调价时只改本文件并重启服务，
// 工具描述会自动更新；README/Skill 中的价格文字需同步（或只写「以官网为准」）。
// 二期建议：API 平台提供价格查询接口后，MCP 改为动态拉取，调价零改动。
export const PRICES = {
  parse_video_link: "0.015 元/次",
  extract_transcript: "0.15 元/次",
  reverse_prompt: "按分钟计时计费",
  create_erase_task: "0.45 元/分钟（整分钟取整，最长 10 分钟）",
  create_enhance_task: "0.36 元/分钟（整分钟取整，最长 10 分钟）",
};

export const priceNote = (tool) =>
  `参考价 ${PRICES[tool]}，实际扣费以 VidTidy 服务端返回的 cost 为准。`;
