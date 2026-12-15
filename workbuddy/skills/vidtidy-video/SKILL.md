---
name: vidtidy-video
description: 净影 VidTidy 视频处理 - 链接解析、文案提取、反推提示词、字幕区域擦除、高清修复、任务查询与文件上传
version: 0.3.0
author: VidTidy
---

# 净影 VidTidy 视频处理

处理用户自有或已获授权的视频。不得用于去除他人水印搬运等侵权用途；用户意图明显侵权时应拒绝并说明。

## 可用工具

| 工具 | 用途 | 计费 |
| --- | --- | --- |
| parse_video_link | 解析 30+ 平台分享链接，返回视频直链 | 付费 |
| extract_transcript | 提取视频语音文案/字幕文本 | 付费 |
| reverse_prompt | 反推 AI 视频生成提示词 | 付费 |
| create_erase_task | 创建字幕/区域擦除异步任务，返回 task_id | 付费 |
| create_enhance_task | 创建高清修复异步任务，返回 task_id | 付费 |
| get_balance | 查询账户余额（元），付费调用前先查 | 免费 |
| get_task | 按 task_id 查询任务状态与结果链接 | 免费 |
| get_upload_url | 获取本地文件预签名上传地址（PUT 直传后用 fileUrl 建任务） | 免费 |

## 注意事项

- 付费工具调用前先用 get_balance 查余额，余额不足时提示用户充值，不要反复重试。
- 付费工具调用前必须向用户说明将按 VidTidy API 计费（失败自动退回），用户确认后才传 `confirm=true`；未确认时不要调用。
- 擦除/修复是异步任务：创建后告知用户 task_id 和预计数分钟，间隔查询 get_task，不要重复创建同一任务。
- 擦除由服务端自动识别字幕/水印区域，无需也不支持传框选坐标；输入须为视频直链，分享链接先 parse_video_link，本地文件先 get_upload_url 上传。
- get_task 的 kind 须与创建工具对应（erase/enhance/transcript/infer）。
- 无独立余额查询：余额看付费工具响应里的 balance 字段。
- parse_video_link 可直接传整段分享文案，服务端自动提取链接、展开短链重试；失败返回结构化错误（error_type + suggestion），按 suggestion 引导用户，不要原样重试同一链接超过一次。
- 报错为余额不足时，引导用户到 https://vidtidy.cn 充值；报错为密钥无效时，引导用户检查连接器里填写的 API Key。
- 结果链接可能有时效，提醒用户及时下载保存。
