// 分享文案链接提取与短链展开。
// 评测教训（2026-12-14 WorkBuddy 质量检测）：用户/agent 常把整段分享文案
// （含口令与短链）或跳转后的分享页地址传入，上游解析直接失败且只回一句
// 「解析失败」。这里在 MCP 层先把链接抠干净、展开短链，再多形态重试。

const URL_RE = /https?:\/\/[^\s<>"'，。；、）】」]+/gi;

// 从整段分享文案里提取第一个 URL；没有协议头时尝试补 https://
export function extractUrl(input) {
  if (!input) return "";
  const text = String(input).trim();
  const m = text.match(URL_RE);
  if (m && m.length) return cleanUrl(m[0]);
  const bare = text.match(/(?:v\.douyin\.com|www\.douyin\.com|iesdouyin\.com|b23\.tv|xhslink\.com|v\.kuaishou\.com)\/[^\s<>"'，。；、）】」]+/i);
  if (bare) return cleanUrl("https://" + bare[0]);
  return text;
}

// 清理粘连尾巴：抖音短码是单段且不含点号，短链后面粘的「5.12」之类要截掉
export function cleanUrl(url) {
  let u = String(url).trim().replace(/[，。；、）】」]+$/, "");
  const dy = u.match(/^(https?:\/\/v\.douyin\.com\/[A-Za-z0-9_-]+)\/?/i);
  if (dy) return dy[1] + "/";
  return u;
}

const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

// 跟随短链跳转拿到最终地址（不下载正文）。失败返回 null，不抛错。
export async function resolveRedirect(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { "User-Agent": MOBILE_UA },
      redirect: "follow",
      signal: controller.signal,
    });
    // 只需要最终 URL，正文直接丢弃
    try { await res.body?.cancel(); } catch {}
    return res.url && res.url !== url ? res.url : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 从展开后的地址里提取抖音作品页标准链接
export function douyinVideoPage(url) {
  if (!url) return null;
  const m =
    url.match(/\/video\/(\d{10,})/) ||
    url.match(/[?&](?:modal_id|aweme_id|item_id)=(\d{10,})/) ||
    url.match(/\/(?:share\/video|note)\/(\d{10,})/);
  return m ? `https://www.douyin.com/video/${m[1]}` : null;
}

// 生成待尝试的链接形态（去重、保序）：提取后的原链接 → 展开长链 → 抖音作品页
export async function linkVariants(input) {
  const first = extractUrl(input);
  const variants = [first];
  if (/v\.douyin\.com|b23\.tv|xhslink\.com|v\.kuaishou\.com/i.test(first)) {
    const resolved = await resolveRedirect(first);
    if (resolved) {
      variants.push(resolved);
      const page = douyinVideoPage(resolved);
      if (page) variants.push(page);
    }
  } else {
    const page = douyinVideoPage(first);
    if (page && page !== first) variants.push(page);
  }
  return [...new Set(variants.filter(Boolean))];
}
