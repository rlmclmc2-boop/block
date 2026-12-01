# Hyper-Block 多维文明固化与全维度穿透 · 落地实施方案

> 本文档为并行开发唯一事实来源（Single Source of Truth）。所有子线程须严格遵守文件所有权、冻结状态契约、API 签名、事件时序与性能红线；禁止擅自跨文件修改或更改冻结接口。

---

## 1. 核心机制与玩法定稿

### 1.1 统一 10 槽与“开门”门槛
- 保留 L2（`b043`–`b066`）、L3（`b067`–`b088`）、L4（`b089`–`b108`）现有主线建筑、拓扑、`ERA` 与 4 个 `vfx-pack-*.js`（零改动复用）。
- 每个上层文明（L2、L3、L4）都拥有 **10 个直属下层文明槽位**（索引 `0..9`）：
  - L2 拥有 10 个 L1 槽位；
  - L3 拥有 10 个 L2 槽位（每个新建 L2 同样需要 10 个 L1 槽位）；
  - L4 拥有 10 个 L3 槽位（每个新建 L3 同样需要 10 个 L2 槽位）。
- **开门规则**：任一父文明必须**自己直属的 10 个子槽全部固化**（`solidMask === 1023`），才解锁该父文明的首栋主线建筑（`b043` / `b067` / `b089`）。彻底移除旧版 `techLevel >= 10` 锁与 `auto_loop` 每 6 秒加栈刷币逻辑。
- **并发限制**：同一父文明同一时刻**最多只允许 1 个活跃未固化子槽**在建（必须先固化或推进当前活体槽，才可开启下一个空槽，防止同时铺一堆浅槽叠临时分与存档膨胀）。

### 1.2 固化（Solidify）与连续饱和函数
- **本地持续产率 `r_local`**：仅计算本世界内部建筑的持续期望秒产，**严禁**包含父层供币、跨层穿透倍率及 `b107` 外部加成（防止 `b107` 污染固化资格与重复放大）。
- **未固化临时权重 $S(u) \in [0, 0.95]$**：
  - 使用 `HB.BN` 计算大数对数归一化：
    $$u = \frac{\log_{10}(1 + r_{\text{local}})}{\log_{10}(1 + r_{\text{ref}})}$$
  - 全域连续单调分段曲线（在 `u=0.25` 与 `u=1.0` 处连续可微无倒挂）：
    - $u \le 0.25$：$S(u) = 0.05 \cdot (u / 0.25)^2$
    - $0.25 < u \le 1.0$：$S(u) = 0.05 + 0.80 \cdot \frac{u - 0.25}{0.75}$
    - $u > 1.0$：$S(u) = 0.85 + 0.10 \cdot (1 - e^{-1.5(u - 1)})$（上限 `0.95`）
- **固化判定与原子结算**：
  - 固化资格：`b042`/`b066`/`b088` 已解锁 **且** `r_local >= R_solid`（或已获得自动直达固化特权且推进到位）。
  - 执行固化时触发**原子结算**：先用旧收益结清至当前时刻 → 将该槽贡献锁定为 `1.0`（100% 满额静态晶体） → 父节点 `solidMask |= (1 << slotIdx)`、清除 `liveIds[slotIdx]` → 将被固化子节点的 `solidSubtotal` 连同该子节点自身记入父节点的 `solidSubtotal` → 从 `worlds` 销毁该实体并清理缓存 → 若销毁的是 `viewingWorldId` / `runningWorldId`，立即迁移至最近存活祖先并选中该晶体槽。
  - 固化后该槽**永久不可进入**，每槽终身只可固化记账一次。

### 1.3 首次升维原子流程
- 从某个层首次达成坍缩条件（`b042`/`b066`/`b088` 解锁且 `runEarned >= collapseTarget`）升维时（L1→L2、L2→L3、L3→L4）：
  1. 若无上层父节点，创建上层父世界（递增对应 `createdByLayer`）；
  2. 将当前达标下层世界直接绑定为父节点的槽 `#0`（不再清空丢失首局成果），并立即执行一次**原子固化**（记入槽 `#0` 晶体、保留其历史 `solidSubtotal`、释放活体、发放首层启动奖励 `1` 上层货币）；
  3. 若当前世界已有父节点（即作为父节点某个子槽运行并达成终章门槛），则直接固化当前槽即可。

### 1.4 递进自动化阶梯（按不可回退 `createdByLayer` 与父槽号判定）
- **阶梯判定**：根据各层历史创建总序号 `ordinal`（从 1 起永不回退）及槽位索引 `slotIdx`（`0..9`）：
  - **L2 `ordinal === 1`（第 1 个 L2）**：
    - 槽 `#0` 随首次 L1 坍缩自动带入并固化；
    - 槽 `#1` 起解锁 `auto_click + auto_upgrade + auto_expand` 辅助；
    - 槽 `#2` 起开放授权式 `auto_unlock`（自动拓荒，带预算保护）；
    - 槽 `#3..#9` 逐步提高速度倍率与自动免费初始等级/扩建，让第 1 个 L2 的 10 槽建设呈现明显加速。
    - 开新槽消耗适量梯度蓝图（既消纳开门前溢出蓝图，又保证第 10 槽固化后恰好可顺畅起步 `b043`）。
  - **L2 `ordinal === 2`（第 2 个 L2，L3 开启后）**：
    - 自带 L3 跨层元加速 + 全核心自动化；
    - 槽 `#0`：高速推进（目标 ~5 分钟左右通关，玩家开局交互即可）；
    - 槽 `#1`：超高速 + 授权自动拓荒（玩家只需点几下关键操作/确认即可快速毕业）；
    - 槽 `#2..#9`：解锁**全自动机**，自动按规则极快建满并自动固化该槽。
  - **L2 `ordinal >= 3`（第 3 个 L2 及之后）**：
    - 解锁**全局 L1 自动固化**：立即自动推进全宇宙**所有已创建的未固化 L1 实体**快速直达固化（仅消费当刻已创建合法槽位，绝不提前透支未来父文明的空槽）；此后每新开一个 L1 槽位即刻快速自动完成并固化。
  - **L3 / L4 对称递进**：
    - L3 `ordinal === 2` 时对其直属 L2 启用同样阶梯（首 L2 快速手推 → 次 L2 点几下 → 第 3–10 L2 全自动机固化）；
    - L3 `ordinal >= 3` 时自动推进全宇宙所有已创建的未固化 L2 直接固化；
    - L4 终局（`b098` 后 / 后续阶段）同理自动固化所有已创建未固化 L3。

### 1.5 双轨收益与全维度穿透增幅
- **直属基础供币**：已固化子槽（权重 1.0）及活体槽（权重 $S(u)$）直接按本层配置速率向直属父节点供给货币，确保首个固化槽即可独立攒够 `b043`（100 BP）/ `b067`（200 ENT）/ `b089`（450 LAW），空槽零保底。
- **全维度穿透倍率**：
  - 全局统计每个来源层 $s \in \{1, 2, 3\}$ 的：`solidCount[s]`（全宇宙历史固化总数 = 根及所有存活节点的直属未销毁子节点外加折叠进各层的 `solidSubtotal[s-1]`）和 `liveWeight[s]`（当前仍存活未固化节点的饱和权重之和）。
  - 对任意目标层 $t \in \{2, 3, 4\}$，来源层 $s < t$ 提供有上限的穿透倍率贡献（按来源层固定容量与上限，各来源层只计一次，避免级联复利爆炸）：
    - 例：目标层本地建筑总乘区 $\times (1 + \sum_{s < t} B_{s \to t})$，其中 $B_{s \to t}$ 按固定容量封顶（如对直属上层给予稳定成长倍率，对跨两/三层给予可见但有明确天花板的规模增益）。
  - `b107`（原初指尖）外部加成与穿透倍率在每条有效收益路径上只应用一次，且**绝不计入** `r_local` 与固化资格判定。

---

## 2. 冻结状态契约（v2）与 API 签名

### 2.1 v2 存档与运行态结构
```js
// 根状态 (version: 2)
{
  version: 2,
  saveRev: 0,
  lastSaveTime: Number,
  rootId: 'w_1_1',            // 初始根世界 ID（最顶层已解锁世界，升维时更新为新建的最顶层根世界）
  viewingWorldId: 'w_1_1',    // 当前 UI 查看的世界 ID
  runningWorldId: 'w_1_1',    // 当前活跃推进的叶子世界 ID（或当前最前端活跃世界）
  createdByLayer: [1, 0, 0, 0], // 各层历史创建的永久计数（L1..L4），固化不回退
  worlds: {                   // 仅保存未固化的存活世界
    [worldId]: {
      id: worldId,
      layer: 1 | 2 | 3 | 4,
      ordinal: Number,        // 本层永久创建序号 (1-based)
      parentId: String | null,
      slotIdx: Number | null, // 在父节点中的槽位 0..9，根节点为 null
      currency: BN,
      runEarned: BN,
      totalEarned: BN,
      collapseCount: Number,
      ratePerSec: BN,         // 当前总秒产展示值
      localRatePerSec: BN,    // 剥离外部跨层加成的本地建筑持续期望秒产
      selectedId: String,
      blocks: {
        [blockId]: { unlocked, count, level, progress, surge? } // 仅含本层 blocks
      },
      auto: {
        stage: Number,        // 自动化阶梯等级 (0..4)
        grants: { auto_click, auto_upgrade, auto_expand, auto_unlock, hyper_boost, auto_solidify },
        authorized: Boolean,  // 玩家是否已授权自动拓荒
        queueSlot: Number | null, // 当前自动队列负责的子槽索引
        phaseSec: Number      // 自动推进累积相位
      },
      slots: null | {         // L1 为 null；L2/L3/L4 持有 10 槽
        liveIds: Array(10),   // string | null
        solidMask: Number,    // 10-bit bitmask (0..1023)
        solidSubtotal: [0, 0, 0] // 已折叠进本节点的 L1/L2/L3 历史晶体数
      }
    }
  },
  discovered: { b001: true, ... },
  buyAmount: 1 | 10 | 'max' | 'milestone',
  autoTimer: 0,
  stats: { totalClicks: 0, totalCollapses: 0, playTimeSec: 0 }
}
```
- **运行态缓存（不入档）**：
  - `penetration`: `{ rev: 0, solidCount: [0,0,0], liveWeight: [0,0,0], multByLayer: [1,1,1,1], bySource: ... }`
  - `worldMods`: `Map<worldId, { prodMult, speedMult, penRev, ... }>`
  - `tickPlans`: `Map<worldId, ...>`

### 2.2 `HB.Engine` 冻结对外 API（UI & VFX 严禁绕过直接改状态）
- **查询**：
  - `getState()`
  - `getViewingWorld()` / `getActiveWorld()` / `getWorld(worldId)`
  - `getBreadcrumb(worldId)` -> `[{ worldId, layer, ordinal, slotIdx, label }, ...]`
  - `getSlotDefs(parentId)` -> `[{ slotIdx, status: 'empty'|'live'|'ready'|'solid', worldId, weight, localRate, threshold, openCost, canOpen }, ...]`
  - `getPenetrationSummary(layerId)` -> `{ rev, mult, bySource: [{ sourceLayer, solidCount, liveWeight, mult }] }`
  - `canSolidify(worldId)` -> `{ ok, reason, localRate, threshold, weight }`
  - `getSceneView(worldId)` -> `{ worldId, sceneRev, layer, selectedId, unlocked, blocks, slots, slotDefs, canCollapse }`
  - 兼容保留并新增 `worldId` 可选参数：`getBlockYield(id, mods, worldId)`、`getBlockCycle(id, mods, worldId)`、`getLayerIncomeBreakdown(worldId)`、`getLayerAuraBreakdown(worldId)`、`getBlockYieldBreakdown(id, worldId)`、`getUpgradeCost(id, amount, worldId)`、`getExpandCost(id, worldId)`、`getBlockUnlockCost(id, worldId)`、`getPurchasePreview(id, action, levels, worldId)`、`canCollapse(worldId)`、`getCollapseProgress(worldId)`。
- **命令**（统一返回 `{ ok: boolean, reason: string, worldId: string | null }`）：
  - `enterSlot(parentId, slotIdx)`：切入查看活体子槽（只改 `viewingWorldId`，可选设 `runningWorldId`）
  - `exitToParent()`：返回当前查看世界的父层
  - `switchRootLayer(layerId)` / `selectWorld(worldId)`：安全切换查看世界
  - `createSlot(parentId, slotIdx)`：在当前父世界开启新子槽（受单活体并发上限与梯度费用校验）
  - `setRunningWorld(worldId)`：显式切换活跃运行节点（切换前结清旧路径至当前时刻）
  - `solidifyWorld(worldId)`：手动执行原子固化
  - `toggleAutoAuth(worldId, enabled)`：开关授权式自动拓荒
  - `act(worldId, blockId, action, amount)`：统一购买/点击/扩建/升级入口，执行前校验 `worldId` 仍然存活（防延迟点击误花父层货币）
  - `collapseWorld(worldId)`（保留 `doCollapse` 别名）：执行升维首次封装或新建上层世界
- **事件**：`produce`, `unlock`, `solidify`, `collapse`, `worldChanged` 全部携带 `{ worldId, ... }`。

---

## 3. 统一 4 步事务顺序与性能优化规范

1. **统一事务顺序**（`tick`、`tickBulk`、切换 `runningWorldId`、手动 `act` 共用）：
   - **Step A 生产入账**：沿着 `runningWorldId → root` 最多 4 个节点，全部使用**上一段倍率**结清至时刻 `t`（到期周期、自动点击、`surge`、直属槽供币）。
   - **Step B 本层自动购买**：按「授权自动拓荒（只为当前可达下一节点预留预算，不饿死前置）→ 自动扩建 → 自动升级」执行；购买后重算本世界本地持续产率 `localRatePerSec`。
   - **Step C 固化与开门**：按低层优先、父创建序号、槽号升序处理自动固化；原子替换权重、写 `solidMask`、折叠 `solidSubtotal`、释放实体、`solidMask === 1023` 开门首栋主线建筑；若销毁当前指针，立即迁移至最近存活祖先。
   - **Step D 穿透与父购**：增量更新 `penetration`（仅当实际倍率变动时递增 `penetration.rev`），再触发已授权的父层自动购买。
2. **离线 7 天事件分段（目标 `< 50ms`）**：
   - 沿用 `findPurchaseTick` 思想，在最多 4 个活跃节点候选中找最早的「可负担购买拍 / 自动机阶段完成 / 单槽固化 / 第 10 槽开门 / 区间终点」，无事件区间批量推进，禁止回放 241.92 万个 0.25s 拍。
3. **缓存失效与零 GC**：
   - `worldMods` 与 `tickPlans` 按 `worldId` 存储；普通升级仅标脏单格与直接子格（跨 5 级）；跨里程碑/解锁/扩建重建本世界 plan；`penetration.rev` 变化时受影响层懒刷新外部倍率，绝不遍历整棵树；世界销毁时同步 `delete` 所有 Map 缓存。
4. **十槽矩阵 VFX 与 UI 复用**：
   - 十槽布局于汇流原点 `(0,0)` 左侧**两列五行**：`gx = -2, -1`, `gy = -2..2`（共 10 格）。汇流原点本身 `(0,0)` 保留为十槽总汇流点，连向 `b043` / `b067` / `b089`。
   - `tile-vfx.js` 按 `drawerId = 'civ_l1' | 'civ_l2' | 'civ_l3'` 原样复用 4 个 `vfx-pack-*.js`，零修改特效包。
   - 区分四态：空槽静态线框 / 活体复用文明特效+进度 / 可固化叠共享时钟高亮脉冲 / 已固化晶体态缓存静态帧并停用粒子。十槽短支线随拓扑变化离屏栅格化，保留 `scale < 0.8` 与 `> 48` 节点 LOD 降级。
   - `ui.js` 按 `worldId + sceneRev` 差分复用 `tileDomMap`、`floatPool`、`rankPool`、`lastInspectorSig`，保留 250ms 元数据与 1s 榜单节流。

---

## 4. 并行文件所有权切分（严格零冲突）

### Wave 1（规则与纯模块层 · 4 路并行 `gpt-6.2-sol -Effort high -ServiceTier ultrafast`）
1. **W1-Data** — 独占 `hyper-block/js/data-blocks.js`
   - 新增 `SLOT_COORDS`（`gx: -2|-1, gy: -2..2`）、`LAYER_SOLIDIFY_CFG`（各层 `rRef`, `solidThreshold`, `slotOpenCosts`, `directIncomePerSec`, `penetrationWeights`）、`AUTO_STAGES` 阶梯配置；保留 `LAYERS`/`ERAS`/`RAW_BLOCKS`/`LAYER_CURVES`/`CIV_BLOCKS`/`CHILDREN`。
2. **W1-Multiverse** — 独占新建 `hyper-block/js/multiverse.js`
   - 实现 `HB.Multiverse`：v2 初始状态工厂、世界/子槽创建与单活体限制校验、`calcSlotWeight(localRate, layerId)` 连续 S 型函数、原子固化折叠（`solidMask`、`solidSubtotal`、指针安全迁移）、全局自动固化（仅消费已创建合法槽）、穿透统计与差量重算、面包屑与槽列表查询。
3. **W1-Auto** — 独占新建 `hyper-block/js/world-auto.js`
   - 实现 `HB.WorldAuto`：基于 `createdByLayer` 与 `slotIdx` 计算自动化阶梯、授权拓荒预算预留规则、全自动机标准推进速度与下一自动固化事件时间计算。
4. **W1-Save** — 独占新建 `hyper-block/js/world-save.js`
   - 实现 `HB.WorldSave`：`encode(state)` / `decode(raw)`、v2 树完整性与 `BN` 合法性校验、v1→v2 安全迁移（保留余额、建筑、已开主线、自动化权益；`stacks` 不折算晶体；保持 `saveRev` 防重放控制）。

### Wave 2（引擎、UI、VFX、测试接入 · 4 路并行 `gpt-6.2-sol -Effort high -ServiceTier ultrafast`）
1. **W2-Engine** — 独占 `hyper-block/js/engine.js`
   - 整合 `Multiverse`/`WorldAuto`/`WorldSave`，实现所有冻结查询/命令 API、Map 级缓存与按 `rev` 懒失效、4 步统一事务、`tickBulk` 分段结算、IndexedDB+镜像存储。
2. **W2-UI** — 独占 `hyper-block/js/ui.js`、`hyper-block/index.html`、`hyper-block/styles.css`
   - `index.html` 按序引入新脚本；实现面包屑、运行中标记、画布两列五行 10 槽矩阵交互、固化按钮与穿透明细面板、自动退场与延迟点击 `worldId` 校验。
3. **W2-VFX** — 独占 `hyper-block/js/tile-vfx.js`
   - 接入 `Engine.getSceneView(worldId)` 与带 `worldId` 的 `triggerPulse`；实现 10 槽四态视觉、支线离屏缓存、换场清图缓存与残影。
4. **W2-Tests** — 独占 `hyper-block/tests/cross-review.cjs`
   - 更新 VM 加载脚本清单与 v2 夹具，实现 P0-01~P1-09 全部校验、递进节奏验证、穿透跳幅检查、v1→v2 迁移与 7 天离线性能基准测试。

### Wave 3（集成打包与集中验收）
- 运行 `node D:\block\build_index_2.js` 生成 `D:\block\index_2.html`；
- 运行 `node D:\block\hyper-block\tests\cross-review.cjs` 执行全部功能、数值、7 天离线（`< 50ms`）与长尾验证；
- 若出现缺陷，按原文件所有权派回对应 `sol` 线程修复并复验。

---

## 5. BUG 查证清单（Wave 3 集中验收必过）

| 编号 | 潜在 BUG | 易错模块 | 代码防御点 | Wave 3 最终查证 |
|---|---|---|---|---|
| P0-01 | 首次升维丢首槽或重复发奖 | Engine / Multiverse | 建父、挂 `#0`、固化、迁移指针一次提交，成功后才发事件 | 连点、自动与手动同刻、提交前后重载；断言一父一晶体 |
| P0-02 | 九槽偷开门或十槽仍锁 | Engine / UI | 购买、预览、自动拓荒共用本父 `solidMask===1023`；清理旧十阶锁及 `auto_loop` 发币路径 | 九槽有钱仍锁；十槽缺钱可达但不可买；十槽足额可买（覆盖 `b043`/`b067`/`b089`） |
| P0-03 | 全局自动固化透支未来槽，折叠父层重算后代 | Multiverse / WorldAuto | 只消费已创建合法槽；清位、置位、小计转移幂等 | 混合空槽、活体、晶体触发两次，再固化父层；逐层对账 |
| P0-04 | 退场后点击花错世界的钱 | Engine / UI | 提交内分别修复浏览、运行指针；延迟命令复核原 `worldId` | 浏览甲、运行乙，固化其中之一并重放旧点击；核对指针及余额 |
| P0-05 | `b107` 重乘或污染固化资格 | Engine / 穿透 | 本地产率剥离外部倍率；每条有效路径只应用一次 | 购买 `b107` 前后对照本地产率、有效产出、固化资格；切屏重载复核 |
| P0-06 | v1 迁移重复补时或覆盖新档 | WorldSave / 持久化 | `stacks` 不折算晶体；迁移沿用 `saveRev` 冲突检查，事务成功才推进时间戳 | 早期及满科技旧档、迁移中断、双标签陈旧写入；核对余额、权益与胜出版本 |
| P0-07 | 离线用期末倍率回算七天或父购两次 | `tickBulk` | 段内用旧倍率；同刻依次生产、购买、固化、开门、更新穿透、父购 | 在第十槽与父购同刻处切档；整段和分段比较余额、位图、购买序列 |
| P1-08 | 同层换世界残留连线、脉冲或 DOM | UI / TileVFX | 图缓存识别世界与拓扑版本；换场清脉冲、浮字及旧事件 | 两个相同布局世界连续切换并自动退场，查错线、残影、节点数 |
| P0-09 | 源码页可用、单文件白屏 | HTML / 构建 / 测试入口 | 网页与 VM 共用核心脚本顺序，UI 最后加载 | 分别打开源码页与 `index_2.html`，验证脚本顺序与核心流程 |
