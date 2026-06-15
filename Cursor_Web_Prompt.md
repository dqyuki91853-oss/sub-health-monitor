# Cursor Web 开发 Prompt v2：亚健康监测与预警模型

> **适用范围**：本 prompt 用于在已有代码基础上继续开发。已完成的部分标注 ✅，待开发的部分标注 ⏳。
>
> **项目路径**：`web_app/`
> **启动方式**：`cd web_app/frontend && npm run dev`（前端）+ `cd web_app/backend && python app.py`（后端）

---

## 0. 已完成的代码架构（请先阅读现有代码再修改）

### 0.1 目录结构
```
web_app/
├── frontend/                    # React + TypeScript + Vite + Tailwind
│   ├── src/
│   │   ├── App.tsx              # 路由入口（react-router-dom）
│   │   ├── main.tsx             # 入口
│   │   ├── index.css            # Tailwind + 全局样式
│   │   ├── types/health.ts      # ✅ 完整类型定义（ThresholdDef, AnalysisResult 等）
│   │   ├── stores/healthStore.ts # ✅ Zustand 状态管理
│   │   ├── utils/thresholds.ts  # ✅ 13 项阈值表（前端展示用）
│   │   ├── components/
│   │   │   ├── MetricCard.tsx   # ✅ 指标卡片组件（可靠性标识 + 阈值评估）
│   │   │   └── RadarChart.tsx   # ✅ ECharts 雷达图
│   │   └── pages/
│   │       ├── Dashboard.tsx    # ✅ 主仪表盘（表单输入 + 多 Tab 展示）
│   │       ├── DataUpload.tsx   # ✅ Apple Health XML 导入
│   │       ├── VoiceLog.tsx     # ⚠️ 基础版（录音+文字，无智能追问）
│   │       ├── Alerts.tsx       # ✅ 预警中心
│   │       └── Settings.tsx     # ✅ 设置（用户信息 + AW 精度局限说明）
│   └── ...
├── backend/
│   ├── app.py                   # ✅ Flask API（3 个端点 + XML 流式解析）
│   └── scoring_engine.py        # ✅ 完整评分引擎（9 方向 + 阈值评估 + 饮食情绪提取）
└── ...
```

### 0.2 已实现功能（✅）
- [x] Apple Health Export XML 流式解析（支持 10万+ 记录）
- [x] 13 项 Apple Watch 指标阈值表（前后端各一份，数据一致）
- [x] 9 方向亚健康评分引擎（高尿酸、代谢综合征、NAFLD、贫血、IBS、运动表现、心理健康、脑雾、女性健康基础框架）
- [x] 饮食嘌呤关键词提取（规则引擎，6 类高风险 + 6 类保护食物，支持 OR 值）
- [x] 情绪关键词检测（8 种情绪类型）
- [x] Zustand 全局状态管理
- [x] MetricCard 组件（可靠性标识、阈值评估颜色、AW 精度警告）
- [x] ECharts 雷达图
- [x] Apple Watch 精度局限说明（6 条 AW 注意事项展示在 Settings 页面）
- [x] 预警时间线（Alert 中心）
- [x] 基础语音识别（Web Speech API，中文）
- [x] React Router 5 页面路由（/、/upload、/voice-log、/alerts、/settings）

### 0.3 重要约束（请遵守）
1. **所有阈值数字不可修改**，来自 `Cursor_Web_Prompt.md §4` 的文献数据
2. **TypeScript 类型**定义在 `types/health.ts`，新增字段时扩展已有 interface
3. **Zustand store** 在 `stores/healthStore.ts`，新增全局状态在此文件中添加
4. **前后端阈值必须一致**，修改时同步更新 `utils/thresholds.ts` 和 `scoring_engine.py`
5. **默认本地存储**，不上传服务器（语音数据本地 Web Speech API 处理，LLM 调用仅发送脱敏文本片段）

---

## ⏳ 待开发任务（按优先级排列）

---

## 任务 1（最高优先级）：饮食记录智能追问系统

> 详细规格请参考同目录下 `饮食记录_智能追问模块_Prompt.md`
> 以下为该模块的核心要求摘要。

### 1.1 改造 VoiceLog.tsx

当前 `VoiceLog.tsx` 只有基础录音 + 关键词提取，需要完整改造为智能追问交互流程。

**核心流程**：
```
用户口述/文字
    → 规则引擎初步提取（已有 scoring_engine.extract_foods_from_text）
    → 模糊检测（识别分量模糊、复合菜品、细节缺失）
    → 如果置信度 < 阈值 → 弹出追问卡片
    → 用户回复 → 增量合并回原记录
```

### 1.2 需要实现的具体功能

#### A. 分量模糊检测与追问

当用户输入匹配以下模式时，触发分量追问：
- `一份`、`一碗`、`一碟`、`一点`、`一些`、`差不多` → 追问具体克数/大小
- 仅有食物名无数量 → 追问分量
- `外卖`、`外面吃的`、`食堂`、`聚餐`、`火锅` → 展开场景追问

追问 UI：轻量卡片，提供选项（非开放文本），参考实物体系：
- 1 拳头 ≈ 150g 米饭
- 1 副扑克牌 ≈ 100g 肉类
- 1 手掌 ≈ 100g 鱼类

#### B. 复合菜品拆解

检测到以下菜品时，展开子成分：
- 面类（牛肉面、拉面、拌面等）→ 面体 + 浇头 + 蔬菜 + 汤底 + 油
- 包子/饺子/馄饨 → 面皮 + 馅料（追问什么馅儿 + 大小）
- 盖饭/炒饭 → 米饭 + 浇头 + 酱汁
- 火锅 → 锅底 + 各涮品 + 蘸料 + 饱腹度
- 奶茶/饮品 → 杯型 + 甜度 + 加料

#### C. 菜品细节追问

- "吃了包子" → 追问什么馅儿（猪肉大葱 / 牛肉 / 三鲜 / 素馅）
- "喝了奶茶" → 追问杯型（中杯/大杯）、甜度（无糖/三分/五分/七分/全糖）、加料
- "吃了牛肉" → 追问部位（牛腩/牛腱/肥牛）和烹饪方式（红烧/清炖/爆炒）

### 1.3 追问频次控制

- 每日最多 3 轮追问
- 每轮最多 4 个子问题
- 连续跳过 3 次 → 当天关闭追问
- 同一菜品出现 ≥ 3 次 → 使用历史默认值，不再追问

### 1.4 实现方案

**前端新增组件**：
- `src/components/FollowUpCard.tsx` — 追问卡片组件
- `src/components/PortionSelector.tsx` — 分量选择器（带实物参考图）
- `src/components/CompositeDishBreakdown.tsx` — 复合菜品拆解面板

**后端新增端点**（在 `app.py` 中）：
- `POST /api/followup/detect` — 接收文本，返回检测到的模糊项列表
- `POST /api/followup/merge` — 接收原始记录 + 用户追问回复，返回合并后的结构化数据

**LLM 集成（Phase 2）**：
- 当前用规则引擎兜底
- 预留 `POST /api/llm/extract` 接口（已存在），后续接入 LLM 替换规则引擎
- LLM Prompt 模板见 `饮食记录_智能追问模块_Prompt.md` 第 4 节

---

## 任务 2：Apple Watch 数据自动填充到分析

### 2.1 问题

当前 Dashboard 使用手动输入表单，用户导入 Apple Watch 数据后需要手动抄数值。应在导入后自动计算关键指标的近期均值，并填充到分析表单。

### 2.2 需求

在 DataUpload 导入成功后：
1. 自动计算每项指标的 7 天/30 天均值
2. 自动填充到 Dashboard 的表单中（用户可手动覆盖）
3. 在 DataUpload 页面显示「一键分析」按钮，直接跳转分析

**实现方案**：
- 在 `stores/healthStore.ts` 中新增 `aggregatedMetrics` 字段
- 数据导入后在后端 `POST /api/parse-xml` 响应中增加 `aggregations` 字段
- Dashboard 读取 `aggregatedMetrics` 自动填充表单

---

## 任务 3：完善前端页面路由

当前只有 5 个页面，需按原始 prompt 补充以下页面路由：

| 路径 | 页面 | 说明 |
|---|---|---|
| `/diet` | 饮食分析 | 食物模式热力图、营养素缺口、嘌呤/果糖趋势 |
| `/sleep` | 睡眠分析 | 睡眠分期堆叠图、趋势、异常 |
| `/heart` | 心脏健康 | RHR、HRV、ECG、Cardio Recovery 合集 |
| `/metabolic` | 代谢健康 | 综合代谢仪表（NAFLD + 糖尿病 + 尿酸） |
| `/mental` | 心理健康 | 情绪趋势、压力评分、倦怠预警 |
| `/women` | 女性健康 | 周期追踪、PCOS、围绝经期（如适用） |

每个新页面复用现有组件（MetricCard、RadarChart）和状态管理。

---

## 任务 4：数据可视化增强

### 4.1 时间序列图表（使用 ECharts）

- **RHR 趋势图**：X=日期，Y=bpm，叠加 80 bpm 阈值线（标注 🏥 强证据）
- **HRV 趋势图**：X=日期，Y=ms，不显示绝对阈值，显示偏离个人基线的百分比
- **步数趋势图**：X=日期，Y=步数，叠加 3,143 / 6,000 / 8,000 阈值线
- **睡眠分期堆叠图**：按天展示 REM / 核心 / 深度分布，标注 AW 深睡可能低估
- **饮食-手表相关性视图**：X=日期，双 Y 轴（饮食嘌呤得分 + 次日 RHR/HRV 变化）

### 4.2 饮食模式热力图

- X=周/月，Y=食物类别，颜色深浅 = 食用频率
- 食物类别：红肉、海鲜、含糖饮料、酒精、蔬菜、奶制品等

---

## 任务 5：阈值表补充

现有阈值表缺少以下在原始 prompt §4 中定义的指标，需补充：

### 5.1 睡眠阈值补充
需要新增 `SleepHours`、`DeepSleepPercent`、`SleepEfficiency` 三个指标到 `utils/thresholds.ts` 和 `scoring_engine.py`：

| 指标 | 阈值 | 健康含义 | 证据等级 |
|---|---|---|---|
| 总睡眠时间 < 6h | 长期 | HR 1.12-1.30 vs 7h | 🏥 强 |
| 总睡眠时间 > 9h | 长期 | U 形关系，HR 1.30+ | 🏥 强 |
| 总睡眠时间 7-8h | 最低全因死亡率点 | U 形谷底 | 🏥 强 |
| 深睡比例 < 15%（<65岁） | 低于正常范围底线 | 可能提示抑郁/睡眠呼吸暂停 | 💡 启发式 |
| 睡眠效率 < 85% | 碎片化睡眠 | 与炎症/CV风险相关 | 📊 中等 |

### 5.2 ECG/房颤阈值补充
| 阈值 | 健康含义 | 证据等级 |
|---|---|---|
| AW ECG 判读为"房颤" | 汇总灵敏度 94.8%，特异度 95.0% | 🏥 强 |
| PPG 被动通知 | 灵敏度仅 21.4% — 不可用于筛查 | 🏥 强 |

---

## 任务 6：数据模型扩展

在 `types/health.ts` 中新增：

```typescript
// 饮食追问相关
interface FollowUpQuestion {
  id: string;
  foodItemIndex: number;
  questionText: string;
  options: FollowUpOption[];
  priority: 'P0' | 'P1' | 'P2' | 'P3';
}
interface FollowUpOption {
  label: string;
  value: string;
  estimatedNutrients?: Record<string, number>;
}

// Apple Watch 聚合指标
interface AggregatedMetrics {
  resting_hr_7d: number;
  resting_hr_30d: number;
  hrv_sdnn_7d: number;
  vo2max_latest: number;
  steps_avg_7d: number;
  steps_avg_30d: number;
  sleep_hours_avg_7d: number;
  // ... 其他指标
}

// 扩展 HealthRecord（已有，但需确保支持）
// 扩展 AnalysisResult（已有，但需添加睡眠/ECG 阈值结果）
```

---

## 任务 7：预警通知优化

当前预警仅显示在 Alerts 页面。需增加：

1. **首页预警横幅**：在 Dashboard 顶部常驻显示当前最高级别预警
2. **浏览器通知**：当检测到 🔴 红灯预警时，使用 Web Notification API 推送
3. **预警建议**：每条预警附带 1-2 条可操作的建议（如「建议减少高嘌呤食物」→ 链接到饮食分析页）

---

## 任务 8：后端增强

### 8.1 饮食拆解代理端点

在 `app.py` 中新增：

```python
@app.route('/api/diet/decompose', methods=['POST'])
def decompose_dish():
    """复合菜品拆解 API"""
    # 接收: { dish_name: "红烧牛肉面", user_context: {...} }
    # 返回: { sub_items: [...], confidence: 0.8, followup_questions: [...] }
```

### 8.2 时间序列聚合端点

```python
@app.route('/api/metrics/aggregate', methods=['POST'])
def aggregate_metrics():
    """接收历史记录，返回 7d/30d 聚合"""
```

---

## 9. 开发顺序（按此顺序实现，不要跳跃）

1. **任务 1（智能追问）** ← 最高优先级，用户核心需求
2. **任务 2（数据自动填充）** ← 打通导入→分析链路
3. **任务 5（阈值表补充）** ← 补齐睡眠和 ECG 阈值
4. **任务 6（数据模型扩展）** ← 为后续任务打基础
5. **任务 3（页面路由完善）** ← 扩展页面
6. **任务 4（可视化增强）** ← 时间序列图表
7. **任务 7（预警通知优化）** ← 交互完善
8. **任务 8（后端增强）** ← API 补充

---

## 10. 给 Cursor 的特别提醒（不变）

1. **不要编造阈值** — 所有数字来自上述阈值表
2. **区分证据等级** — 🏥 强证据 vs 💡 启发式在 UI 中必须有区分
3. **AW 精度局限必须体现** — HRV 看趋势不看守值，VO₂max 标注低估
4. **食物提取不过度承诺** — 标注置信度，不声称精确卡路里
5. **预警措辞谨慎** — 使用"风险提示"/"建议关注"/"建议就医"
6. **中国食物数据库优先** — 中餐匹配先查中国食物成分表
7. **追问克制** — 每日上限 3 轮，不轰炸用户

---

## 11. 技术栈（当前使用，保持不变）

- **前端**：React 18 + TypeScript + Vite + Tailwind CSS + Zustand + React Router v6 + ECharts
- **后端**：Flask + Python，端口 5002
- **语音**：Web Speech API（浏览器原生，中文识别）
- **数据**：Apple Health Export XML 流式解析（ET.iterparse）
- **存储**：浏览器内存（Zustand），后续可接入 IndexedDB
