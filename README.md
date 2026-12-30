# 午夜 147 (Midnight 147) — v0.7

**AI 创想跨年造物局黑客松作品**：融合 **「固定先后手开球分叉 × 斯诺克策略卡牌构筑 × 斩杀线第二形态三阶段真实物理收官 × 马克·塞尔比专属超分斯诺克解球」** 的纯 Web 像素风 Roguelike 游戏。

## 环境要求

- **Node.js**: 22 LTS
- **包管理器**: 仅使用 `npm`

## 两人分工与目录结构

- `docs/午夜147_完整设计提案_修正版_v0.7.md`：最新玩法与状态机设计提案
- `docs/午夜147_两人分工与协同开发手册_v0.7.md`：两人分工、接口契约与排期
- `AGENTS.md`：两人共享的 AI 编程协作铁律
- `src/shared/types.ts`：**唯一真相源**，A/B 模块间通信契约
- `src/shared/mocks.ts`：独立并行开发用 Mock 数据
- `src/core/`、`src/data/`、`src/ui/`：**成员 A**（`feat/core-ui`）核心状态机、卡牌遗物数据与 React UI
- `src/table/`、`src/audio/`：**成员 B**（`feat/physics-table`）2D 物理台球引擎、12 套固定球型、D 区开球、演出舞台与音效路由

## 快速开始

```bash
git clone https://github.com/kevindai0170-ai/midnight-147-hackathon.git
cd midnight-147-hackathon
npm install
npm run dev
```

## 独立调试入口

- `http://localhost:5173/?dev=table`：成员 B 物理球桌与 12 套固定球型独立调试台
- `http://localhost:5173/?dev=ui`：成员 A 界面与状态流独立调试台

## 常用命令

- `npm run dev`：启动本地开发服务器
- `npm run dev -- --host`：局域网联调预览
- `npm run typecheck`：TypeScript 严格模式检查
- `npm run build`：类型检查并构建生产包至 `dist/`
- `npm run preview`：离线预览构建产物
