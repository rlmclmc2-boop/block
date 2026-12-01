# HYPER-BLOCK 特效系统设计规范（制图台工业风 · VFX SPEC）

> 本文档固化《HYPER-BLOCK 微缩纪元》画布 Canvas2D 特效系统的视觉规范、几何边界、模块注册契约、全局构图连线规则与防跳帧性能铁律。所有图标包与核心渲染器必须严格遵守本规范。

---

## 1. 视觉美学定位（Tactile Architectural Drafting Desk）

全面对齐新版 UI 的**精密建筑制图台 × 瑞士工业仪表盘**美学：
- **严禁 AI 霓虹模板感**：禁止泛滥的紫/青荧光外发光、禁止大面积扩散光晕（`shadowBlur`）、禁止毛玻璃模糊与彩虹渐变。
- **实体工程配色体系**：
  - 制图底板：`#17191D`
  - 面板表面：`#1E2126`
  - 方块卡片底板：`#252930`
  - 内凹仪表槽：`#121417`
  - 实体结构线：`#323741` / 微倒角高光 `#3F4552`
- **四大语义色（用于连线、脉冲、机械状态与关键结构）**：
  - 暖铜金 `#D99B38`（选中激活、核心原点、协同谐振）
  - 蓝图钴蓝 `#5B8FD9`（上游供给连线、水流/信息/量子传导）
  - 矿石苔绿 `#4EA87E`（净产出、下游受惠、生态与正向光环）
  - 陶土赭红 `#D97348`（速度加速、工业热力、暴击/富矿脉冲）
- **10 纪元低饱和工程色板（`ERA_PALETTES`，`[primary, secondary]`）**：
  - Era 1 原始营地：`['#5EB88D', '#B6E6CE']`
  - Era 2 城邦街区：`['#5B8FD9', '#BFD6F6']`
  - Era 3 蒸汽工业：`['#D97348', '#F2C09E']`
  - Era 4 信息赛博：`['#4EA87E', '#A8E0C6']`
  - Era 5 行星生态：`['#4CA69E', '#A8DFD9']`
  - Era 6 戴森星港：`['#D99B38', '#F2D091']`
  - Era 7 量子矩阵：`['#8A7FD9', '#C8C2F2']`
  - Era 8 宇宙奇点：`['#C96D9A', '#EEBDD4']`
  - Era 9 高维理念：`['#6A9AD9', '#C0D7F5']`
  - Era 10 创世神殿：`['#E0AD4A', '#F7DFAC']`

---

## 2. 方块视口与安全绘制区契约

单个方块 DOM 卡片大小为 `80px × 80px`，世界坐标左上角为 `(x, y)`：
- **顶部角标区**（`y + 2` .. `y + 12`）：DOM 渲染 `.tile-role` 与 `.tile-badge`，Canvas 图标禁止侵入。
- **底部文字与进度区**（`y + 45` .. `y + 80`）：DOM 渲染 `.tile-name`（`top: 46px`）、`.tile-cost`（`top: 60px`）与 `.tile-bar`（`bottom: 3px`）。
- **Canvas 安全展示窗**：
  - 矩形区域：`[x + 6, y + 11, 68, 32]`
  - 默认中心：`(cx, cy) = (x + 40, isLod ? y + 30 : y + 27.5)`
  - 图标绘制边界：**必须严格收敛在 `dx ∈ [-26, 26]`、`dy ∈ [-14, 14]` 以内**。
- **扩建阶位（`tier` 1..5）与降级（`lowDetail`）表现**：
  - `tier` 越高，机械结构层级、刻度线、卫星/齿轮/晶体数量或动态幅度逐级丰富，但不可突破安全区边界。
  - `lowDetail === true`（缩放过远或同屏 > 48 方块）：跳过细碎微粒与次要刻度线，保留主剪影与核心运动。

---

## 3. 模块化注册接口契约

`hyper-block/js/tile-vfx.js` 作为核心引擎，暴露：
```js
HB.TileVFX = {
  init,
  resize,
  setZones,
  invalidateGraph,
  render,           // (now, tileDomMap, getNodePos, cam, st, tileSize, lens)
  triggerPulse,     // (id, kind)
  getVisualMeta,    // (id) -> { id, era, role, seed, phase, primary, secondary, pRgb, sRgb, ... }
  registerDrawers,  // (drawerMap) 注册 { [id]: fn }
  hasDrawer,        // (id) -> boolean
  getRegisteredIds  // () -> string[]
};
```

### 图标绘制函数签名
每个方块（`b001`..`b108`、`civ_l1`..`civ_l3`）必须在对应特效包中通过 `HB.TileVFX.registerDrawers({ ... })` 注册独立函数：
```js
function drawBlock(c, cx, cy, t, tier, meta, lowDetail, info) { ... }
```
- `c`：`CanvasRenderingContext2D`（已自动设置好视口变换与 `globalAlpha`）。
- `cx, cy`：展示窗中心坐标。
- `t`：经防跳帧限幅后的平滑时间（单位秒，已叠加方块专属相位与超频倍率）。
- `tier`：`1..5` 整数，代表扩建阶位。
- `meta`：`getVisualMeta(id)` 返回的对象，内置预计算好的 `primary`、`secondary`、`pRgb`、`sRgb` 及常用透明度字符串（如 `p14`, `p24`, `p45`, `p75`, `s30`, `s55` 等），避免绘制函数内拼接字符串。
- `lowDetail`：`boolean`，满载/缩小时为 `true`。
- `info`：`{ unlocked, selected, hyper, progress, techLevel, dim, lens }`。

---

## 4. 全局构图、连线与透视契约

1. **背景画布（`#tile-bg-canvas`）**：
   - **制图底板坐标网格**：使用离屏 Canvas 预烘焙 `16px / 64px` 细十字刻度图样（`createPattern`），零每帧重复循环绘制。
   - **区划构图氛围（`setZones`）**：围绕每个已开启的纪元区划框，绘制精密工程角标、微小坐标编号、克制低透明背景网底（仅在非压暗区域体现质感，不抢前景）。
   - **全图工程走线**：沿方块间连接采用正交/45° 工程折线，两端配 4px 方形焊盘，在线路上以均匀节拍流动精简数据包；关键主干线（Hub/Capstone/Origin）双轨加固。
2. **前景画布（`#tile-vfx-canvas`）**：
   - **透视联动（`lens`）**：支持 `'standard' | 'auras' | 'production' | 'build'`。当 `rec.cache.dim === true` 时，`standard` 压暗至 `0.56`，其余透视模式压暗至 `0.30`，高亮目标方块清晰锐利。
   - **选中上下游工程连线（`lens === 'standard'`）**：
     - 上游父节点 → 选中方块：蓝图钴蓝 `#5B8FD9` 实线 + 箭头 + 流动脉冲点 + 中点深底方框徽标 `+XX%`（调用 `Engine.getChainEdgePercent`）。
     - 选中方块 → 下游子节点：矿石苔绿 `#4EA87E` 实线 + 箭头 + 流动脉冲点 + 中点深底方框徽标 `+XX%`。
     - 协同联动边（`synergy`）：暖铜金 `#D99B38` 虚线（流动虚线偏移）+ 菱形锚点 + 中点徽标 `+XX%`（若与父子边共线则法向偏移 `14px` 防遮挡）。
   - **脉冲波纹（`triggerPulse`）**：点击、暴击（`crit`）、富矿（`surge`）、叠层/升级（`stack`）在展示窗内扩散克制的方框/同心圆工程波纹，并短暂加速相连走线数据流。

---

## 5. 防跳帧与高性能渲染铁律（Anti-Frame-Jump）

所有代码必须通过以下 5 项硬性检查，防止切后台回前台卡顿、瞬间跳帧、GC 抖动或状态污染：

1. **单调限幅动画时钟**：
   - 必须维护模块级 `animTime` 与 `lastFrameNow`；每帧 `const rawDt = lastFrameNow === 0 ? 0.016 : (now - lastFrameNow) * 0.001;`
   - 强制钳制：`const dt = rawDt <= 0 ? 0 : (rawDt > 0.05 ? 0.05 : rawDt); animTime += dt;`
   - 禁止直接用 `now * 0.001` 作为无限跳变的动画时间基准（切换标签页或休眠恢复时 `now` 突增会导致所有角度/波纹瞬间跳变）。
   - 脉冲生命周期优先跟随 `animTime` 或在恢复帧平滑推进，禁止 `NaN` 或负半径传给 `arc()`。
2. **零 `shadowBlur` 与零 `ctx.filter`**：
   - 禁止设置 `c.shadowBlur > 0` 或 `c.filter`。需要层次感时使用实心微偏移投影或 1px 亮暗边线模拟。
3. **热路径零渐变与零大对象分配**：
   - 禁止在 `render`、走线循环或任何图标 `drawBlock` 函数中调用 `createLinearGradient` / `createRadialGradient`。
   - 禁止每帧创建 `new Map()` / `new Set()` / `Array.map()` / `Array.filter()`；图缓存与脉冲对象池必须复用到帧间。
4. **Canvas 状态洁癖**：
   - 任何使用 `c.setLineDash([...])` 的函数，必须在绘制结束后立即恢复 `c.setLineDash([])` 与 `c.lineDashOffset = 0`。
   - 修改 `globalAlpha` 时必须保存并还原为进入前的 `prevAlpha`；严禁破坏外部平移/缩放栈（`save()` / `restore()` 必须成对或 `try/finally` 包裹）。
5. **视口裁剪与 108 格压测流畅性**：
   - 世界空间视口外的方块和连线必须跳过绘制；`activePulses` 数组设置硬上限（如 `<= 28`），溢出时复用最老槽位。
