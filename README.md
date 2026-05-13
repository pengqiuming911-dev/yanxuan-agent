# Feishu Knowledge Agent

基于 `docs/architecture.md` 搭建的 TypeScript monorepo，包含：

- `apps/web`: Next.js 前端、聊天接口、OAuth 回调、同步触发页
- `apps/worker`: 以当前用户 token 运行的批量同步任务入口
- `packages/feishu-sdk`: 飞书 token、文档、表格、权限校验封装
- `packages/vectordb-client`: 向量库上传与检索封装
- `packages/rag-engine`: 检索、权限过滤、答案生成编排
- `packages/shared-types`: 共享类型

## 启动

1. 复制 `.env.example` 为 `.env.local` 或 `.env`
2. 安装依赖：`pnpm install`
3. 启动 Web：`pnpm --filter web dev`
4. 运行一次同步：`pnpm sync:run`

## 当前实现边界

- 当前版本按“用户登录 -> 用 user_access_token 同步本人可访问文档 -> 聊天时继续按本人权限过滤”的方式运行。
- 聊天链路已按“先向量检索，再按用户权限过滤，再喂给模型”的架构组织。
- 飞书、模型、VectorDB 都通过 HTTP 适配层接入，便于后续替换成官方 SDK。
- 本地 VectorDB 可以只配置 `VECTOR_DB_BASE_URL`；`VECTOR_DB_API_KEY` 为空时不会附带鉴权头。
- 没有管理员授权时，不再尝试团队空间级应用同步；只同步当前登录用户能访问的资源。
- 文档里提到的 Phase 0-3 所需骨架已落下；真正接入生产账号时，需要补充真实接口地址、鉴权密钥、任务调度和持久化存储。

## 批量同步文件夹

- 在 `.env.local` 里设置 `SYNC_ROOT_FOLDERS`
- 支持填写飞书文件夹 URL 或 folder token
- 示例：

```env
SYNC_ROOT_FOLDERS=https://kcngap16uccc.feishu.cn/drive/folder/HINVfSPnPl266ad6xVschyK4nnb,https://kcngap16uccc.feishu.cn/drive/folder/PQRsfVv8klu9q1d6sUFcQi0XnAh,https://kcngap16uccc.feishu.cn/drive/folder/OpD8fdrXVllRqOdIKa0cjgjinFb
```
