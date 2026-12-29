# 5 分钟上架 Apify Store 变现指南（80% 分成 + 原生支持 AI/MCP 调用）

## 第 1 步：免费注册 Apify 账号
1. 打开 https://console.apify.com/ 用 GitHub 或 Google 免费注册登录（**\$0 注册费**，每月自带 \$5 免费算力测试额度）。

## 第 2 步：一键上传部署你的 Actor（2 种方式任选）
### 方式 A：通过 GitHub 仓库关联（最省事，以后改代码自动重建）
1. 在 GitHub 新建一个公开或私有仓库 `apify-ai-markdown-extractor`，把本目录全部文件（不含 `node_modules`）上传进去。
2. 在 Apify Console 左侧点 **Actors → Create new → Link Git repository**，粘贴你的 GitHub 仓库地址 → 点 **Build**，等 1 分钟自动构建成功！

### 方式 B：用 Apify CLI 一行推送
```powershell
cd "G:\我的云端硬盘\makemoney\apify-ai-markdown-extractor"
npx.cmd -y apify-cli login
npx.cmd -y apify-cli push
```

## 第 3 步：开启 Pay-Per-Event（PPE）收费并发布到 Apify Store
1. 在 Actor 页面点 **Publication（发布）**：
   - **Make public** 打开（让全球开发者和 AI Agent 搜到你的 Actor）；
   - **Categories** 勾选 `AI`、`Developer tools`、`Automation`；
   - **SEO Title**：`AI-Ready Web-to-Markdown & Structured Table Extractor (RAG / MCP)`
2. 点 **Monetization（变现）**：
   - 选择 **Pay per event（按事件计费）**；
   - 配置与 `.actor/pay_per_event.json` 一致的 2 个事件：
     - `actor-start`: `$0.0005`
     - `page-extracted`: `$0.002`
   - Apify 扣除极低算力成本后，**80% 净收入归你**，每月自动结算（支持 PayPal / Wise / 银行电汇）。
3. 自己跑 1 次测试（输入 `https://tools.crismon.studio` 跑 3 页），确认运行绿勾 + 输出完美，即可正式上架 Apify Store！
