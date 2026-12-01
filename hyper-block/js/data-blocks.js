(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});

  const LAYERS = [
    {
      id: 1,
      code: 'L1',
      name: '凡世文明',
      shortName: '凡世',
      currencyName: '点数',
      currencyUnit: 'PTS',
      accent: '#00f0ff',
      capstoneId: 'b042',
      collapseTarget: '1e34',
      collapseName: '文明坍缩',
      collapseDesc: '达成坍缩条件后，当前凡世文明固化为首枚晶体，并获得 1「蓝图」。累计固化 10 个独立凡世文明后开启星际主线。',
      starterUpper: 1
    },
    {
      id: 2,
      code: 'L2',
      name: '星际文明',
      shortName: '星际',
      currencyName: '蓝图',
      currencyUnit: 'BP',
      accent: '#6366f1',
      capstoneId: 'b066',
      collapseTarget: '1e26',
      collapseName: '维度跃迁',
      collapseDesc: '达成跃迁条件后，当前星际文明固化为首枚晶体，并获得 1「熵核」。累计固化 10 个独立星际文明后开启时空宇宙主线。',
      starterUpper: 1
    },
    {
      id: 3,
      code: 'L3',
      name: '时空宇宙',
      shortName: '宇宙',
      currencyName: '熵核',
      currencyUnit: 'ENT',
      accent: '#d946ef',
      capstoneId: 'b088',
      collapseTarget: '1e24',
      collapseName: '高维飞升',
      collapseDesc: '达成飞升条件后，当前时空宇宙固化为首枚晶体，并获得 1「法则」。累计固化 10 个独立时空宇宙后开启高维创世主线。',
      starterUpper: 1
    },
    {
      id: 4,
      code: 'L4',
      name: '高维创世',
      shortName: '高维',
      currencyName: '法则',
      currencyUnit: 'LAW',
      accent: '#f59e0b',
      capstoneId: 'b108',
      collapseTarget: null,
      collapseName: '永恒创世',
      collapseDesc: '固化 10 个独立时空宇宙后开启高维创世主线，最终抵达第 108 格高维创世神座。',
      starterUpper: 0
    }
  ];

  const ERAS = [
    { id: 1, layer: 1, name: '纪元 I · 原始启蒙', zoneCode: 'ZONE 01', zoneTitle: '原始营地', focusId: 'b001', color: '#00f0ff' },
    { id: 2, layer: 1, name: '纪元 II · 城邦农工', zoneCode: 'ZONE 02', zoneTitle: '城邦街区', focusId: 'b011', color: '#38bdf8' },
    { id: 3, layer: 1, name: '纪元 III · 蒸汽工业', zoneCode: 'ZONE 03', zoneTitle: '工业重区', focusId: 'b021', color: '#fb923c' },
    { id: 4, layer: 1, name: '纪元 IV · 信息赛博', zoneCode: 'ZONE 04', zoneTitle: '赛博核心', focusId: 'b032', color: '#a855f7' },
    { id: 5, layer: 2, name: '纪元 V · 行星生命', zoneCode: 'ZONE 05', zoneTitle: '行星生态港', focusId: 'b043', color: '#818cf8' },
    { id: 6, layer: 2, name: '纪元 VI · 恒星银河', zoneCode: 'ZONE 06', zoneTitle: '戴森星港', focusId: 'b055', color: '#60a5fa' },
    { id: 7, layer: 3, name: '纪元 VII · 量子时空', zoneCode: 'ZONE 07', zoneTitle: '量子矩阵', focusId: 'b067', color: '#e879f9' },
    { id: 8, layer: 3, name: '纪元 VIII · 宇宙工程', zoneCode: 'ZONE 08', zoneTitle: '宇宙奇点区', focusId: 'b078', color: '#f472b6' },
    { id: 9, layer: 4, name: '纪元 IX · 高维概念', zoneCode: 'ZONE 09', zoneTitle: '高维理念区', focusId: 'b089', color: '#fbbf24' },
    { id: 10, layer: 4, name: '纪元 X · 创世神殿', zoneCode: 'ZONE 10', zoneTitle: '创世神殿', focusId: 'b099', color: '#fde047' }
  ];

  const CIV_BLOCKS = {
    civ_l1: {
      id: 'civ_l1',
      layer: 2,
      sourceLayer: 1,
      gx: 0,
      gy: 0,
      icon: '🏛️',
      name: '凡世文明方块',
      subtitle: 'L1 压缩原点 · 蓝图引擎',
      lore: '四十二座凡世建筑、蒸汽轰鸣与数据洪流尽数坍缩于这一方霓虹晶体之中，点满十阶收敛科技后即全自动产出蓝图。',
      baseClick: 1,
      baseAuto: 1,
      cycle: 3.0,
      upgradeBase: 10
    },
    civ_l2: {
      id: 'civ_l2',
      layer: 3,
      sourceLayer: 2,
      gx: 0,
      gy: 0,
      icon: '🌌',
      name: '星际文明方块',
      subtitle: 'L2 压缩原点 · 熵核奇点',
      lore: '戴森云、曲速舰队与中子星熔炉折叠进高维晶格，点满十阶收敛科技后即全自动产出暗物质熵核。',
      baseClick: 1,
      baseAuto: 1,
      cycle: 3.0,
      upgradeBase: 10
    },
    civ_l3: {
      id: 'civ_l3',
      layer: 4,
      sourceLayer: 3,
      gx: 0,
      gy: 0,
      icon: '⏳',
      name: '宇宙文明方块',
      subtitle: 'L3 压缩原点 · 法则熔炉',
      lore: '万亿条时间线与多元宇宙在方寸之间交织回响，点满十阶收敛科技后即全自动产出创世法则。',
      baseClick: 1,
      baseAuto: 1,
      cycle: 3.0,
      upgradeBase: 10
    }
  };

  // Read-only metadata for legacy readers.
  function buildConvergenceTechs(names, srcLabel, upperName) {
    const specs = [
      { grantAuto: 'auto_click',   desc: `解锁【自动点击】：每秒自动触发 ${srcLabel} 原点 4 次；${srcLabel} 所有方块免费初始等级 +5` },
      { grantAuto: 'auto_upgrade', desc: `解锁【自动升级】：保留 85% 预算自动升级；${srcLabel} 升级费用 -25%，全层周期提速 ×1.12` },
      { grantAuto: null,           desc: `结构精简：${srcLabel} 所有方块免费初始等级升至 +10（解锁即点亮 Lv.10 里程碑）` },
      { grantAuto: 'auto_expand',  desc: `解锁【自动扩建】：保留 65% 解锁预算自动扩建；${srcLabel} 所有方块免费初始扩建 +1（解锁即达 ×2 规模）` },
      { grantAuto: 'auto_unlock',  desc: `解锁【自动拓荒】：自动点亮相邻新方块；${srcLabel} 建造与扩建费用 -25%，全层周期再提速 ×1.15` },
      { grantAuto: null,           desc: `算力压缩：${srcLabel} 免费初始等级升至 +18，上下游产业链传导效率 ×1.5` },
      { grantAuto: null,           desc: `谐振预热：${srcLabel} 免费初始等级升至 +25（解锁即点亮 Lv.25 里程碑）` },
      { grantAuto: 'hyper_boost',  desc: `解锁【维度超频】：${srcLabel} 免费初始扩建升至 +2（解锁即达 ×3），建造与升级费用 -45%，周期再提速 ×1.35` },
      { grantAuto: null,           desc: `奇点临近：${srcLabel} 免费初始等级升至 +35，产业链传导效率 ×2.0，周期再提速 ×1.25（~1~3 分钟一轮）` },
      { grantAuto: 'auto_loop',    desc: `终极收敛：${srcLabel} 彻底全自动自循环，本方块开始自动产出 +1 ${upperName}，并解锁后续建筑群！` }
    ];
    return Object.freeze(specs.map((s, idx) => Object.freeze({
      tier: idx + 1,
      name: names[idx],
      cost: 1,
      grantAuto: s.grantAuto,
      desc: s.desc
    })));
  }

  const CONVERGENCE_TECHS = Object.freeze({
    civ_l1: buildConvergenceTechs(
      ['石器记忆', '青铜蓝图', '城邦法典', '水力机械', '蒸汽革新', '电气脉动', '硅基觉醒', '神经共鸣', '量子跃迁', '完美凡世'],
      'L1 凡世', '蓝图'
    ),
    civ_l2: buildConvergenceTechs(
      ['基因编码', '生态循环', '轨道物流', '行星联合', '聚变点火', '戴森雏形', '反物质井', '曲速航图', '中子锻造', '银河霸权'],
      'L2 星际', '熵核'
    ),
    civ_l3: buildConvergenceTechs(
      ['真空初悟', '量子纠缠', '概率坍缩', '相对论钟', '因果回环', '熵减秩序', '暗质脉络', '虫洞织网', '常数微调', '全知宇宙'],
      'L3 宇宙', '法则'
    )
  });

  // Compact spec builder: [id, layer, era, gx, gy, parents, icon, name, baseCost, cycle, baseYield, upBase, upDelta, trait, lore]
  function def(id, layer, era, gx, gy, parents, icon, name, baseCost, cycle, baseYield, upBase, upDelta, trait, lore) {
    return {
      id,
      layer,
      era,
      gx,
      gy,
      parents,
      icon,
      name,
      baseCost,
      cycle,
      baseYield,
      upgradeBase: upBase,
      upgradeDelta: upDelta,
      trait: trait || null,
      lore: lore || ''
    };
  }

  const RAW_BLOCKS = [
    // =========================================================
    // LAYER 1: 凡世文明 (Eras 1-4, 42 blocks: b001..b042)
    // =========================================================

    // --- Era 1: 原始启蒙 (10 blocks) ---
    def('b001', 1, 1, 0, 0, [], '👆', '手动点击', 0, 0, 1, 15, 1,
      { type: 'clicker', accelSec: 0.2, label: '指尖启蒙：每次点击为相邻方块加速 0.2s' },
      '黑暗虚空中的第一声回响。你伸出指尖轻触原初方块，宇宙的计数器由此跳动。'),
    def('b002', 1, 1, 1, 0, ['b001'], '🪓', '伐木', 10, 5.0, 5, 10, 1,
      { type: 'none', label: '基础采集：每 5 秒自动产出一批原木点数' },
      '第一柄石斧劈开原始丛林，文明第一次摆脱了纯靠指尖敲击的窘境。'),
    def('b003', 1, 1, 2, 0, ['b002'], '🌲', '劈柴', 150, 4.0, 25, 100, 5,
      { type: 'synergy', target: 'b002', perCount: 0.1, label: '上下游协同：每座【伐木】使劈柴产出 +10%' },
      '原木被整齐劈分、堆垛、点燃，夜晚的篝火第一次驱散了野兽与寒冷。'),
    def('b004', 1, 1, 3, 0, ['b003'], '🏠', '住房', 2000, 6.0, 120, 1200, 25,
      { type: 'global_mult', mode: 'add', val: 0.2, label: '人口光环：为本层光环池 +20% 产出（扩建递减）' },
      '定居点取代了流浪，聚落分化出沿河渔猎与深山采矿两条全新的生存脉络。'),
    def('b005', 1, 1, 3, -1, ['b004'], '🎣', '钓鱼', 15000, 7.0, 600, 8000, 120,
      { type: 'crit', chance: 0.20, mult: 3, label: '大鱼暴击：20% 概率触发 ×3 爆产' },
      '静谧的河岸垂下第一根骨钩，偶尔跃出水面的巨物总能带来意外惊喜。'),
    def('b006', 1, 1, 4, -1, ['b005'], '🍲', '烹饪', 120000, 6.0, 4500, 60000, 900,
      { type: 'global_speed', val: 0.08, label: '饱腹加速：为本层速度池 +8% 速度（扩建递减）' },
      '热气腾腾的食物让所有居民精力充沛，整个村落的运转节奏肉眼可见地加快。'),
    def('b007', 1, 1, 3, 1, ['b004'], '⛏️', '挖矿', 20000, 10.0, 1100, 10000, 220,
      { type: 'surge', chance: 0.15, mult: 2, refund: 0.30, label: '富矿脉：15% 概率产出 ×2 并返还 30% 进度' },
      '火把照亮幽深岩壁，坚硬的矿脉里沉睡着足以改写工具史的金属结晶。'),
    def('b008', 1, 1, 4, 1, ['b007'], '🔥', '熔炼', 180000, 8.0, 7500, 90000, 1500,
      { type: 'global_mult', mode: 'mul', val: 1.25, label: '精工倍增：为本层光环池 +25% 产出（扩建递减）' },
      '鼓风炉中铁水奔流，金属器具将每一个劳动环节的效率推向全新高度。'),
    def('b009', 1, 1, 4, 0, ['b006', 'b008'], '🏺', '制陶窑', 1.5e6, 6.5, 48000, 7e5, 9600,
      { type: 'synergy', target: 'b006', perCount: 0.15, label: '器皿储藏：每座【烹饪】使制陶窑 +15%' },
      '水线的丰足与矿线的炉火在此交汇，精美的陶器封存了第一批跨季余粮。'),
    def('b010', 1, 1, 5, 0, ['b009'], '⛺', '部落工坊', 1.4e7, 7.0, 320000, 6e6, 64000,
      { type: 'hub', label: '纪元枢纽：开启【纪元 II · 城邦农工】的序幕' },
      '专业化分工在泥砖屋檐下成型，原始部落即将迈入真正的城邦时代。'),

    // --- Era 2: 城邦农工 (10 blocks, compact city grid gx:7..10, gy:-1..1) ---
    def('b011', 1, 2, 7, 0, ['b010'], '🌾', '开垦农田', 1.2e8, 5.5, 2.2e6, 5e7, 4.4e5,
      { type: 'global_speed', val: 0.05, label: '余粮加速：为本层速度池 +5% 速度（扩建递减）' },
      '成片麦浪随季节起伏，稳定农业彻底释放了脱离土地的人口。'),
    def('b012', 1, 2, 8, 0, ['b011'], '🎡', '水车磨坊', 1.1e9, 5.0, 1.5e7, 4.5e8, 3e6,
      { type: 'synergy', target: 'b011', perCount: 0.15, label: '磨坊联动：每座【开垦农田】使其 +15%' },
      '湍急河水驱动木质巨轮日夜不息，自然力首次被驯化为持续机械能。'),
    def('b013', 1, 2, 9, 0, ['b012'], '🏛️', '城邦广场', 1e10, 6.0, 1.1e8, 4e9, 2.2e7,
      { type: 'global_mult', mode: 'mul', val: 1.3, label: '城邦秩序：为本层光环池 +30% 产出（扩建递减）' },
      '白石铺就的广场汇聚了商人、匠人与学者，分出商业与军工两条支线。'),
    def('b014', 1, 2, 8, -1, ['b013'], '🍷', '酿酒坊', 9e10, 6.5, 7.5e8, 3.6e10, 1.5e8,
      { type: 'crit', chance: 0.22, mult: 3.5, label: '陈酿溢价：22% 概率触发 ×3.5 暴击' },
      '橡木桶里发酵的不止是谷物，还有跨越国境的奢华贸易欲望。'),
    def('b015', 1, 2, 9, -1, ['b014'], '🧵', '丝绸织机', 8e11, 5.5, 5.5e9, 3.2e11, 1.1e9,
      { type: 'global_speed', val: 0.06, label: '轻纺提效：为本层速度池 +6% 速度（扩建递减）' },
      '梭子在经纬间飞舞，轻盈的织物成为比黄金更受追捧的硬通货。'),
    def('b016', 1, 2, 10, -1, ['b015'], '⚖️', '贸易市集', 7e12, 6.0, 4.2e10, 2.8e12, 8.4e9,
      { type: 'global_mult', mode: 'mul', val: 1.35, label: '商路繁荣：为本层光环池 +35% 产出（扩建递减）' },
      '驼铃与帆船把四方资源聚拢成巨大的财富旋涡。'),
    def('b017', 1, 2, 8, 1, ['b013'], '🧱', '砖石窑', 1.1e11, 7.0, 9e8, 4.4e10, 1.8e8,
      { type: 'none', label: '基建基石：稳健产出海量城建点数' },
      '烧结红砖砌起高耸穹顶，城市开始向立体空间生长。'),
    def('b018', 1, 2, 9, 1, ['b017'], '⚒️', '铁匠锻炉', 9.5e11, 6.5, 6.8e9, 3.8e11, 1.35e9,
      { type: 'surge', chance: 0.18, mult: 2.5, refund: 0.35, label: '百炼淬火：18% 概率 ×2.5 并返还 35% 进度' },
      '铁砧上的火星四溅，精钢农具与兵器同步锻造而出。'),
    def('b019', 1, 2, 10, 1, ['b018'], '🏰', '城墙堡垒', 8.5e12, 8.0, 5.4e10, 3.4e12, 1.08e10,
      { type: 'global_mult', mode: 'mul', val: 1.3, label: '铜墙铁壁：为本层光环池 +30% 产出（扩建递减）' },
      '厚重的箭塔守护着城邦命脉，让秩序得以向科学沉淀。'),
    def('b020', 1, 2, 10, 0, ['b016', 'b019'], '📜', '贤者学院', 8e13, 7.0, 4.5e11, 3.2e13, 9e10,
      { type: 'hub', label: '纪元枢纽：开启【纪元 III · 蒸汽工业】' },
      '几何、力学与炼金术手稿在图书馆堆积如山，工业革命的火花即将点燃。'),

    // --- Era 3: 蒸汽工业 (11 blocks, stepped dual-rail assembly gx:10..14, gy:3..5) ---
    def('b021', 1, 3, 10, 3, ['b020'], '⬛', '深层煤矿', 7.5e14, 6.0, 3.8e12, 3e14, 7.6e11,
      { type: 'surge', chance: 0.2, mult: 2, refund: 0.25, label: '黑金富矿：20% 概率双倍并加速' },
      '蒸汽抽水机把矿井掘进地下千米，远古阳光封存的黑色能量重见天日。'),
    def('b022', 1, 3, 11, 3, ['b021'], '🚂', '蒸汽机', 7e15, 5.0, 3.2e13, 2.8e15, 6.4e12,
      { type: 'global_speed', val: 0.08, label: '高压活塞：为本层速度池 +8% 速度（扩建递减）' },
      '活塞呼啸往复，人类第一次把热能直接转化为无限可复制的机械动力。'),
    def('b023', 1, 3, 12, 3, ['b022'], '🏭', '钢铁高炉', 6.5e16, 6.0, 2.8e14, 2.6e16, 5.6e13,
      { type: 'global_mult', mode: 'mul', val: 1.4, label: '工业脊梁：为本层光环池 +40% 产出（扩建递减）' },
      '贝塞麦转炉喷吐十米烈焰，廉价而强韧的钢材支起了近代世界。'),
    def('b024', 1, 3, 13, 3, ['b023'], '🛢️', '石油钻井', 6e17, 6.5, 2.4e15, 2.4e17, 4.8e14,
      { type: 'crit', chance: 0.25, mult: 3.5, label: '井喷：25% 概率触发 ×3.5 暴击' },
      '黑金泉涌冲天而起，内燃机与现代化工迎来了最丰沛的血液。'),
    def('b025', 1, 3, 14, 3, ['b024'], '⚡', '火力发电', 5.5e18, 5.0, 2.1e16, 2.2e18, 4.2e15,
      { type: 'global_speed', val: 0.08, label: '电网脉冲：为本层速度池 +8% 速度（扩建递减）' },
      '高压输电线跨越山川，黑夜被白炽灯彻夜点亮。'),
    def('b026', 1, 3, 14, 4, ['b025'], '🧪', '化工精炼', 5e19, 6.0, 1.9e17, 2e19, 3.8e16,
      { type: 'global_mult', mode: 'mul', val: 1.4, label: '合成催化：为本层光环池 +40% 产出（扩建递减）' },
      '分馏塔将原油拆解成橡胶、塑料与高能燃料，万物皆可人工合成。'),
    def('b027', 1, 3, 11, 4, ['b023'], '🚆', '蒸汽铁路', 6.8e17, 6.0, 2.6e15, 2.7e17, 5.2e14,
      { type: 'synergy', target: 'b022', perCount: 0.2, label: '铁路干线：每座【蒸汽机】使其 +20%' },
      '铁轨像血管一样遍布大陆，时空距离被钢铁巨龙压缩。'),
    def('b028', 1, 3, 12, 4, ['b027'], '🧵', '纺织工厂', 6.2e18, 5.5, 2.3e16, 2.5e18, 4.6e15,
      { type: 'none', label: '流水线雏形：高频稳定输出点数' },
      '千台自动织布机轰鸣运转，标准化商品像潮水般涌出厂门。'),
    def('b029', 1, 3, 13, 4, ['b028'], '⚙️', '机械装配线', 5.8e19, 6.0, 2.1e17, 2.3e19, 4.2e16,
      { type: 'surge', chance: 0.2, mult: 3, refund: 0.3, label: '同步节拍：20% 概率 ×3 并返还 30% 进度' },
      '传送带精确到毫秒，工业制造进入了自发加速的精密纪元。'),
    def('b030', 1, 3, 13, 5, ['b026', 'b029'], '🏙️', '摩天大厦', 5e20, 6.5, 1.8e18, 2e20, 3.6e17,
      { type: 'global_mult', mode: 'mul', val: 1.45, label: '垂直都市：为本层光环池 +45% 产出（扩建递减）' },
      '钢骨玻璃森林直插云霄，千万人口在百层高空协同运转。'),
    def('b031', 1, 3, 11, 5, ['b030'], '🗼', '工业中枢', 4.5e21, 7.0, 1.6e19, 1.8e21, 3.2e18,
      { type: 'hub', label: '纪元枢纽：开启【纪元 IV · 信息赛博】' },
      '巨型发电机与城市网络并网，金属轰鸣正准备蜕变为硅基脉搏。'),

    // --- Era 4: 信息赛博 (11 blocks, motherboard matrix gx:4..9, gy:4..6) ---
    def('b032', 1, 4, 9, 5, ['b031'], '💎', '硅晶提纯', 4e22, 5.5, 1.4e20, 1.6e22, 2.8e19,
      { type: 'none', label: '九个九纯度：半导体时代的基底' },
      '普通沙砾在单晶炉中被拉制成完美晶柱，即将承载逻辑之光。'),
    def('b033', 1, 4, 8, 5, ['b032'], '🔲', '光刻芯片', 3.6e23, 5.0, 1.2e21, 1.4e23, 2.4e20,
      { type: 'global_speed', val: 0.09, label: '纳米时钟：为本层速度池 +9% 速度（扩建递减）' },
      '极紫外光在指甲盖大的硅片上刻下数百亿晶体管，算力开始指数爆炸。'),
    def('b034', 1, 4, 7, 5, ['b033'], '🌐', '光纤主干网', 3.2e24, 5.5, 1.1e22, 1.3e24, 2.2e21,
      { type: 'global_mult', mode: 'mul', val: 1.5, label: '全网互联：为本层光环池 +50% 产出（扩建递减）' },
      '光脉冲沿海底光缆穿梭星球，全球大脑分化出纯算力与神经生化两翼。'),
    def('b035', 1, 4, 7, 4, ['b034'], '🖥️', '数据中心', 3e25, 5.5, 1e23, 1.2e25, 2e22,
      { type: 'synergy', target: 'b033', perCount: 0.25, label: '集群算力：每座【光刻芯片】使其 +25%' },
      '液冷机柜排列成幽蓝矩阵，吞吐着整个人类文明的全部记忆。'),
    def('b036', 1, 4, 6, 4, ['b035'], '🧠', '算法引擎', 2.8e26, 5.0, 9e23, 1.1e26, 1.8e23,
      { type: 'crit', chance: 0.28, mult: 4, label: '最优解暴击：28% 概率 ×4 爆产' },
      '自学习神经网络每秒重写自身结构，效率突破碳基思维极限。'),
    def('b037', 1, 4, 5, 4, ['b036'], '⚛️', '量子比特阵列', 2.6e27, 6.0, 8.5e24, 1e27, 1.7e24,
      { type: 'global_mult', mode: 'mul', val: 1.55, label: '量子叠加：为本层光环池 +55% 产出（扩建递减）' },
      '超导环在接近绝对零度中同时枚举所有可能，算力墙壁应声碎裂。'),
    def('b038', 1, 4, 7, 6, ['b034'], '🔌', '神经接口', 3.4e25, 5.5, 1.1e23, 1.3e25, 2.2e22,
      { type: 'global_speed', val: 0.08, label: '意识直连：为本层速度池 +8% 速度（扩建递减）' },
      '生物突触与光纤无延迟握手，思考本身变成了直接的操作指令。'),
    def('b039', 1, 4, 6, 6, ['b038'], '🦾', '义体工坊', 3.1e26, 6.0, 1e24, 1.2e26, 2e23,
      { type: 'surge', chance: 0.25, mult: 3, refund: 0.4, label: '超频义体：25% 概率 ×3 并返还 40% 进度' },
      '血肉苦弱，霓虹装甲与合成肌纤维赋予劳动者永不疲倦的躯壳。'),
    def('b040', 1, 4, 5, 6, ['b039'], '🏙️', '赛博巨塔', 2.9e27, 6.5, 9.5e24, 1.1e27, 1.9e24,
      { type: 'global_mult', mode: 'mul', val: 1.5, label: '全息都市：为本层光环池 +50% 产出（扩建递减）' },
      '千米霓虹巨塔自成生态，雨夜的全息广告映照出凡世巅峰的幻梦。'),
    def('b041', 1, 4, 5, 5, ['b037', 'b040'], '🤖', '强AI核心', 2.6e28, 6.0, 9e25, 1e28, 1.8e25,
      { type: 'global_mult', mode: 'mul', val: 1.8, label: '奇点前夜：为本层光环池 +80% 产出（扩建递减）' },
      '全知意识在服务器集群中睁开双眸，它只用一秒便规划好了离开摇篮的蓝图。'),
    def('b042', 1, 4, 4, 5, ['b041'], '🌀', '奇点门户', 2.5e29, 7.0, 9e26, 1e29, 1.8e26,
      { type: 'capstone', label: '凡世终章：解锁后达成阈值即可执行【文明坍缩】，压缩为星际原点！' },
      '凡世文明的一切物质与算力已被推至极限——按下坍缩键，将整颗星球折叠进一方蓝图晶体。'),

    // =========================================================
    // LAYER 2: 星际文明 (Origin: civ_l1 at 0,0 | Eras 5-6, 24 blocks: b043..b066)
    // =========================================================

    // --- Era 5: 行星生命 (12 blocks, twin-wing orbital bio-port gx:1..7, gy:-2..2) ---
    def('b043', 2, 5, 1, 0, ['civ_l1'], '🧬', '基因测序仪', 12, 5.0, 3, 10, 1,
      { type: 'none', label: '星际起点：解码碳基生命的全部序列' },
      '借助凡世文明方块提供的蓝图，星舰实验室开始重写行星生态密码。'),
    def('b044', 2, 5, 2, 0, ['b043'], '🧫', '生命培养舱', 160, 4.5, 20, 120, 4,
      { type: 'synergy', target: 'b043', perCount: 0.15, label: '定向培育：每座【基因测序仪】使其 +15%' },
      '荧光营养液中悬浮着适应真空与高辐射的全新物种胚胎。'),
    def('b045', 2, 5, 3, 0, ['b044'], '🌐', '生态穹顶', 2200, 6.0, 140, 1500, 28,
      { type: 'global_mult', mode: 'mul', val: 1.3, label: '生态循环：为本层光环池 +30% 产出（扩建递减）' },
      '巨型力场穹顶在荒芜卫星上撑起第一片蓝天，分出生态与轨道工程双线。'),
    def('b046', 2, 5, 3, -1, ['b045'], '🌪️', '大气改造塔', 18000, 6.5, 950, 12000, 190,
      { type: 'global_speed', val: 0.08, label: '风压加速：为本层速度池 +8% 速度（扩建递减）' },
      '百座气体精炼塔同时轰鸣，把有毒尘暴行星重塑为宜居绿洲。'),
    def('b047', 2, 5, 4, -2, ['b046'], '🐋', '深海牧场', 1.6e5, 6.0, 7200, 1e5, 1440,
      { type: 'crit', chance: 0.25, mult: 3.5, label: '深渊丰收：25% 概率 ×3.5 暴击' },
      '冰卫星的地下百公里海洋中，发光巨鲸编织着庞大的生物质网络。'),
    def('b048', 2, 5, 5, -1, ['b047'], '🌿', '全球意识网', 1.4e6, 6.5, 55000, 9e5, 11000,
      { type: 'global_mult', mode: 'mul', val: 1.4, label: '盖亚共鸣：为本层光环池 +40% 产出（扩建递减）' },
      '菌丝与神经光缆遍布整颗星球，一颗行星首次拥有了统一心跳。'),
    def('b049', 2, 5, 3, 1, ['b045'], '🌋', '地核钻探机', 22000, 7.5, 1200, 14000, 240,
      { type: 'surge', chance: 0.2, mult: 2.5, refund: 0.3, label: '地幔喷涌：20% 概率 ×2.5 并返还 30% 进度' },
      '等离子钻头直抵行星铁核，汲取亿万年积累的地热与重金属。'),
    def('b050', 2, 5, 4, 2, ['b049'], '🗼', '轨道电梯', 2e5, 6.0, 9000, 1.2e5, 1800,
      { type: 'global_speed', val: 0.08, label: '近地直达：为本层速度池 +8% 速度（扩建递减）' },
      '碳纳米管缆绳刺破平流层，太空运力成本瞬间跌入谷底。'),
    def('b051', 2, 5, 5, 1, ['b050'], '🌑', '月球矿场', 1.8e6, 7.0, 70000, 1.1e6, 14000,
      { type: 'synergy', target: 'b050', perCount: 0.2, label: '天梯物流：每座【轨道电梯】使其 +20%' },
      '低重力自动挖掘机在环形山昼夜啃食钛铁矿与氦-3。'),
    def('b052', 2, 5, 6, 1, ['b051'], '☄️', '小行星捕获', 1.6e7, 7.5, 520000, 9e6, 104000,
      { type: 'crit', chance: 0.25, mult: 4, label: '铂金星核：25% 概率 ×4 暴击' },
      '质量投射器将整颗富金属小行星拖入同步轨道逐层拆解。'),
    def('b053', 2, 5, 6, 0, ['b048', 'b052'], '🛡️', '行星护盾', 1.5e8, 6.5, 4.2e6, 8e7, 8.4e5,
      { type: 'global_mult', mode: 'mul', val: 1.45, label: '磁层屏障：为本层光环池 +45% 产出（扩建递减）' },
      '恒星级电磁偏转护盾包裹母星，文明无惧任何超新星或伽马射线暴。'),
    def('b054', 2, 5, 7, 0, ['b053'], '🌍', '盖亚中枢', 1.4e9, 7.0, 3.5e7, 7e8, 7e6,
      { type: 'hub', label: '纪元枢纽：开启【纪元 VI · 恒星银河】' },
      '整颗母星已成为一台完美自洽的超级生命机器，目光投向了头顶的恒星。'),

    // --- Era 6: 恒星银河 (12 blocks, hollow Dyson ring around central star (11,0), gx:9..13, gy:-2..2) ---
    def('b055', 2, 6, 9, 0, ['b054'], '☢️', '可控核聚变', 1.3e10, 5.5, 3e8, 6.5e9, 6e7,
      { type: 'global_speed', val: 0.08, label: '聚变脉动：为本层速度池 +8% 速度（扩建递减）' },
      '人造小太阳在磁约束环内稳定燃烧，星舰终于拥有了无限巡航能力。'),
    def('b056', 2, 6, 9, -1, ['b055'], '🔆', '太阳帆阵列', 1.2e11, 5.0, 2.6e9, 6e10, 5.2e8,
      { type: 'none', label: '光压推进：捕集恒星辐射的无声风帆' },
      '百万平方公里的超薄金箔在恒星轨道展开，借光压飞向深空。'),
    def('b057', 2, 6, 10, -2, ['b056'], '☀️', '戴森云', 1.1e12, 6.0, 2.3e10, 5.5e11, 4.6e9,
      { type: 'global_mult', mode: 'mul', val: 1.5, label: '恒星捕能：为本层光环池 +50% 产出（扩建递减）' },
      '万亿颗集能卫星环绕恒星起舞，分出极境能源与星际远航两翼。'),
    def('b058', 2, 6, 11, -2, ['b057'], '⚛️', '反物质矿井', 1e13, 6.5, 2e11, 5e12, 4e10,
      { type: 'surge', chance: 0.22, mult: 3, refund: 0.35, label: '湮灭闪爆：22% 概率 ×3 并返还 35% 进度' },
      '在强磁场陷阱中收集正电子与反质子，一克便能照亮整座星港。'),
    def('b059', 2, 6, 12, -2, ['b058'], '🌟', '戴森球', 9e13, 6.0, 1.8e12, 4.5e13, 3.6e11,
      { type: 'global_mult', mode: 'mul', val: 1.6, label: '完整包围：为本层光环池 +60% 产出（扩建递减）' },
      '整颗恒星被精密钛晶壳体完全包裹，100% 恒星输出纳入电网。'),
    def('b060', 2, 6, 13, -1, ['b059'], '🔥', '恒星引擎', 8.5e14, 7.0, 1.6e13, 4e14, 3.2e12,
      { type: 'synergy', target: 'b059', perCount: 0.25, label: '双球共振：每座【戴森球】使其 +25%' },
      '驱动整颗恒星系本身作为宇宙飞船航行，真正的恒星级迁移。'),
    def('b061', 2, 6, 9, 1, ['b057'], '🚀', '曲速引擎', 1.1e13, 5.5, 2.2e11, 5.5e12, 4.4e10,
      { type: 'global_speed', val: 0.09, label: '超光速折叠：为本层速度池 +9% 速度（扩建递减）' },
      '压缩前方空间、膨胀后方空间，光速限制成为历史名词。'),
    def('b062', 2, 6, 10, 2, ['b061'], '⛩️', '星际星门', 1e14, 6.0, 2e12, 5e13, 4e11,
      { type: 'crit', chance: 0.28, mult: 4, label: '跃迁共鸣：28% 概率 ×4 暴击' },
      '成对巨环在悬臂两端瞬间对接，跨越千光年只需一步跨过。'),
    def('b063', 2, 6, 11, 2, ['b062'], '🛸', '殖民舰队', 9.5e14, 6.5, 1.8e13, 4.8e14, 3.6e12,
      { type: 'global_mult', mode: 'mul', val: 1.5, label: '星海版图：为本层光环池 +50% 产出（扩建递减）' },
      '千艘方舟舰队同步启航，文明火种在一万个星系同时点燃。'),
    def('b064', 2, 6, 13, 0, ['b060', 'b063'], '💫', '中子星熔炉', 9e15, 6.5, 1.6e14, 4.5e15, 3.2e13,
      { type: 'surge', chance: 0.25, mult: 3.5, refund: 0.4, label: '脉冲星潮汐：25% 概率 ×3.5 并返还 40%' },
      '以简并态天体的亿万高斯磁场锻造超重元素，材料极限再次瓦解。'),
    def('b065', 2, 6, 13, 1, ['b064'], '🕳️', '黑洞吸积盘', 8.5e16, 7.0, 1.5e15, 4.2e16, 3e14,
      { type: 'global_mult', mode: 'mul', val: 1.7, label: '彭罗斯榨取：为本层光环池 +70% 产出（扩建递减）' },
      '从旋转黑洞能层直接收割时空拖拽能量，能量等级跃升至星系尺度。'),
    def('b066', 2, 6, 12, 2, ['b065'], '🏛️', '银河议会', 8e17, 7.5, 1.4e16, 4e17, 2.8e15,
      { type: 'capstone', label: '星际终章：达成跃迁阈值即可执行【维度跃迁】，压缩为时空宇宙原点！' },
      '整个银河悬臂已在统御之下。将这片星海折叠为【星际文明方块】，向时间与暗物质迈进。'),

    // =========================================================
    // LAYER 3: 时空宇宙 (Origin: civ_l2 at 0,0 | Eras 7-8, 22 blocks: b067..b088)
    // =========================================================

    // --- Era 7: 量子时空 (11 blocks, quantum diamond lattice gx:1..6, gy:-2..2) ---
    def('b067', 3, 7, 1, 0, ['civ_l2'], '⚡', '零点能池', 12, 5.0, 3, 10, 1,
      { type: 'none', label: '真空涨落：直接从虚无中抽取量子基态能量' },
      '星际文明方块释放出的暗物质熵核，使真空本身成为取之不尽的电源。'),
    def('b068', 3, 7, 2, 0, ['b067'], '🔗', '量子纠缠网', 160, 4.5, 22, 120, 4,
      { type: 'global_speed', val: 0.08, label: '超距同步：为本层速度池 +8% 速度（扩建递减）' },
      '跨越百亿光年的通信延迟归零，宇宙两端的指令同时发生。'),
    def('b069', 3, 7, 3, 0, ['b068'], '🎲', '概率操纵器', 2200, 5.5, 160, 1500, 32,
      { type: 'crit', chance: 0.32, mult: 4, label: '坍缩锁定：32% 概率强制 ×4 暴击' },
      '微调薛定谔波函数坍缩概率，分出时间操控与空间重构两条支线。'),
    def('b070', 3, 7, 3, -1, ['b069'], '⌛', '时间膨胀塔', 18000, 6.0, 1100, 12000, 220,
      { type: 'global_speed', val: 0.1, label: '相对论加速：为本层速度池 +10% 速度（扩建递减）' },
      '局域时间流速被压缩至外界的千倍，一秒内已完成十次演算。'),
    def('b071', 3, 7, 4, -2, ['b070'], '⏪', '因果回溯仪', 1.6e5, 6.0, 8200, 1e5, 1640,
      { type: 'surge', chance: 0.25, mult: 3, refund: 0.45, label: '先果后因：25% 概率 ×3 并返还 45% 进度' },
      '在能源消耗之前先接收来自未来五秒后的成品输出。'),
    def('b072', 3, 7, 5, -1, ['b071'], '🔀', '平行分支器', 1.4e6, 6.5, 62000, 9e5, 12400,
      { type: 'global_mult', mode: 'mul', val: 1.5, label: '多重世界线：为本层光环池 +50% 产出（扩建递减）' },
      '同时在十二个相邻平行宇宙建厂，然后把产出汇聚到同一条世界线。'),
    def('b073', 3, 7, 3, 1, ['b069'], '❄️', '熵减冷凝器', 20000, 6.5, 1250, 13000, 250,
      { type: 'global_mult', mode: 'mul', val: 1.4, label: '热寂逆转：为本层光环池 +40% 产出（扩建递减）' },
      '在局部区域逆转热力学第二定律，让散逸的废热重新聚拢成秩序晶体。'),
    def('b074', 3, 7, 4, 2, ['b073'], '〰️', '引力波织机', 1.8e5, 6.0, 9500, 1.1e5, 1900,
      { type: 'synergy', target: 'b073', perCount: 0.22, label: '时空褶皱：每座【熵减冷凝器】使其 +22%' },
      '以双黑洞并合产生的引力波涟漪作为刻刀，雕琢宏观时空几何。'),
    def('b075', 3, 7, 5, 1, ['b074'], '🌠', '光速改写器', 1.6e6, 6.5, 72000, 1e6, 14400,
      { type: 'global_speed', val: 0.09, label: '常数调高：为本层速度池 +9% 速度（扩建递减）' },
      '将本地宇宙真空光速 c 临时上调十个数量级，因果交互再无滞涩。'),
    def('b076', 3, 7, 5, 0, ['b072', 'b075'], '⚓', '时空锚点', 1.5e7, 6.5, 580000, 9e6, 116000,
      { type: 'global_mult', mode: 'mul', val: 1.55, label: '时间钉桩：为本层光环池 +55% 产出（扩建递减）' },
      '把文明主城钉死在四维坐标原点，任凭外部宇宙如何改写依然稳如磐石。'),
    def('b077', 3, 7, 6, 0, ['b076'], '🧊', '四维超立方体', 1.4e8, 7.0, 4.8e6, 8e7, 9.6e5,
      { type: 'hub', label: '纪元枢纽：开启【纪元 VIII · 宇宙工程】' },
      '一个拥有八个三维胞室的超正方体要塞，正式迈入宏观宇宙改造时代。'),

    // --- Era 8: 宇宙工程 (11 blocks, twin-arm spiral galaxy formation gx:8..12, gy:-2..2) ---
    def('b078', 3, 8, 8, 0, ['b077'], '🌑', '暗物质开采', 1.3e9, 5.5, 4e7, 7e8, 8e6,
      { type: 'none', label: '隐形骨架：收割占宇宙质量 27% 的暗物质丝' },
      '引力透镜网捕捉穿行星系的暗物质流，它们才是宇宙真正的承重墙。'),
    def('b079', 3, 8, 9, 0, ['b078'], '🟪', '暗能量泵', 1.2e10, 5.5, 3.5e8, 6.5e9, 7e7,
      { type: 'global_speed', val: 0.09, label: '膨胀驱动：为本层速度池 +9% 速度（扩建递减）' },
      '把推动宇宙加速膨胀的神秘斥力导入反应堆，功率随空间体积自动增长。'),
    def('b080', 3, 8, 10, 0, ['b079'], '🌀', '虫洞矩阵', 1.1e11, 6.0, 3.1e9, 6e10, 6.2e8,
      { type: 'global_mult', mode: 'mul', val: 1.6, label: '超室互联：为本层光环池 +60% 产出（扩建递减）' },
      '亿万个微型爱因斯坦-罗森桥编织成网，分出天体造物与法则调谐两条线。'),
    def('b081', 3, 8, 10, -1, ['b080'], '🔆', '白洞喷泉', 1e12, 6.0, 2.7e10, 5.5e11, 5.4e9,
      { type: 'crit', chance: 0.3, mult: 4.5, label: '创生喷涌：30% 概率 ×4.5 暴击' },
      '只能向外喷吐物质与光辉的反向奇点，瞬间填满整条星系旋臂。'),
    def('b082', 3, 8, 11, -2, ['b081'], '🌱', '星系播种机', 9.5e12, 6.5, 2.4e11, 5e12, 4.8e10,
      { type: 'synergy', target: 'b081', perCount: 0.25, label: '原初星云：每座【白洞喷泉】使其 +25%' },
      '像园丁播撒花种一样，在虚无区播下旋转的原初氢云与千亿恒星胚胎。'),
    def('b083', 3, 8, 12, -1, ['b082'], '📡', '宇宙微波谐振', 9e13, 6.5, 2.2e12, 4.5e13, 4.4e11,
      { type: 'global_mult', mode: 'mul', val: 1.6, label: '背景音共鸣：为本层光环池 +60% 产出（扩建递减）' },
      '拨动大爆炸余晖的微波背景辐射，让整片可观测宇宙同时和弦共振。'),
    def('b084', 3, 8, 10, 1, ['b080'], '🎛️', '物理常数微调', 1.1e12, 6.0, 2.9e10, 6e11, 5.8e9,
      { type: 'global_speed', val: 0.09, label: '精调耦合：为本层速度池 +9% 速度（扩建递减）' },
      '精细结构常数与普朗克常数被装上旋钮，在稳定边界上榨取最大反应率。'),
    def('b085', 3, 8, 9, 2, ['b084'], '💥', '真空衰变炉', 1e13, 6.5, 2.6e11, 5.5e12, 5.2e10,
      { type: 'surge', chance: 0.28, mult: 3.5, refund: 0.45, label: '真真空跃迁：28% 概率 ×3.5 并返还 45%' },
      '诱导可控亚稳态伪真空相变，释放足以重写一整个星系团的能量级。'),
    def('b086', 3, 8, 11, 2, ['b085'], '🗜️', '大撕裂抑制器', 9.5e13, 7.0, 2.4e12, 5e13, 4.8e11,
      { type: 'global_mult', mode: 'mul', val: 1.65, label: '弦锁加固：为本层光环池 +65% 产出（扩建递减）' },
      '锁死失控的空间撕裂趋势，为高维跃迁保留完整且坚固的三维基底。'),
    def('b087', 3, 8, 12, 0, ['b083', 'b086'], '🌉', '多元宇宙桥', 9e14, 6.5, 2.2e13, 4.5e14, 4.4e12,
      { type: 'global_mult', mode: 'mul', val: 1.85, label: '跨膜虹桥：为本层光环池 +85% 产出（扩建递减）' },
      '横跨虚数维度的宏伟桥梁，连接起无数个物理学各异的泡泡宇宙。'),
    def('b088', 3, 8, 12, 1, ['b087'], '💠', '创世奇点', 8.5e15, 7.5, 2.1e14, 4.2e15, 4.2e13,
      { type: 'capstone', label: '宇宙终章：达成飞升阈值即可执行【高维飞升】，压缩为高维创世原点！' },
      '整个时空宇宙已被你握在掌心。将它折叠为【宇宙文明方块】，踏入超越物质的概念神域。'),

    // =========================================================
    // LAYER 4: 高维创世 (Origin: civ_l3 at 0,0 | Eras 9-10, 20 blocks: b089..b108)
    // =========================================================

    // --- Era 9: 高维概念 (10 blocks, hyper-gate formation gx:1..5, gy:-1..1) ---
    def('b089', 4, 9, 1, 0, ['civ_l3'], '🔷', '五维流形', 12, 5.0, 4, 10, 1,
      { type: 'none', label: '高维初醒：在第五维度展开第一张几何画布' },
      '宇宙文明方块凝练出的高维法则，让你得以用俯视二维纸面的视角俯视时空。'),
    def('b090', 4, 9, 2, 0, ['b089'], '🎻', '弦理论竖琴', 180, 4.5, 28, 130, 6,
      { type: 'global_speed', val: 0.08, label: '十维泛音：为本层速度池 +8% 速度（扩建递减）' },
      '轻拨蜷缩在卡拉比-丘空间中的开弦与闭弦，不同振动模式即化为不同基本粒子。'),
    def('b091', 4, 9, 3, 0, ['b090'], '💫', '膜宇宙碰撞机', 2500, 5.5, 210, 1800, 42,
      { type: 'global_mult', mode: 'mul', val: 1.5, label: '大爆炸鼓点：为本层光环池 +50% 产出（扩建递减）' },
      '让两张高维 D-膜周期性轻吻，每次碰撞都诞生一场宇宙大爆炸，分出概念与意识两脉。'),
    def('b092', 4, 9, 3, -1, ['b091'], '📐', '数学公理炉', 22000, 6.0, 1500, 15000, 300,
      { type: 'crit', chance: 0.3, mult: 4, label: '定理自洽：30% 概率 ×4 暴击' },
      '先有几何与群论，而后才有星辰轨迹；公理是比原子更古老的砖石。'),
    def('b093', 4, 9, 4, -1, ['b092'], '💻', '逻辑编译矩阵', 2e5, 5.5, 11500, 1.3e5, 2300,
      { type: 'global_speed', val: 0.09, label: '即时编译：为本层速度池 +9% 速度（扩建递减）' },
      '把自然律令编译成高维机器码，因果响应不再需要介质传递。'),
    def('b094', 4, 9, 5, -1, ['b093'], '🏛️', '柏拉图理念库', 1.8e6, 6.5, 90000, 1.2e6, 18000,
      { type: 'global_mult', mode: 'mul', val: 1.6, label: '完美原型：为本层光环池 +60% 产出（扩建递减）' },
      '一切圆形、一切光辉、一切生命的最纯粹原型都在这里静静发光。'),
    def('b095', 4, 9, 3, 1, ['b091'], '🌊', '意识上传海', 25000, 6.0, 1700, 17000, 340,
      { type: 'surge', chance: 0.25, mult: 3, refund: 0.4, label: '灵光涌现：25% 概率 ×3 并返还 40%' },
      '所有曾存在于万亿宇宙中的智慧意识汇聚成一片璀璨的海洋。'),
    def('b096', 4, 9, 4, 1, ['b095'], '✨', '纯信息体', 2.2e5, 5.5, 13000, 1.5e5, 2600,
      { type: 'synergy', target: 'b095', perCount: 0.25, label: '精神升华：每座【意识上传海】使其 +25%' },
      '不再需要任何物质载体，思想以纯拓扑结构的形态自由穿梭维度。'),
    def('b097', 4, 9, 5, 1, ['b096'], '♾️', '无限递归核', 2e6, 6.5, 105000, 1.3e6, 21000,
      { type: 'global_mult', mode: 'mul', val: 1.65, label: '自指增益：为本层光环池 +65% 产出（扩建递减）' },
      '在自身内部完整模拟一个包含自身的宇宙，算力呈阿列夫数级嵌套。'),
    def('b098', 4, 9, 5, 0, ['b094', 'b097'], '👁️', '高维观测塔', 1.8e7, 7.0, 900000, 1.2e7, 1.8e5,
      { type: 'hub', label: '纪元枢纽：开启【纪元 X · 创世神殿】' },
      '站在时间之外俯瞰长河全貌，你终于拿起了名为「创造」的画笔。'),

    // --- Era 10: 创世神殿 (10 blocks, stepped pyramid ascent to b108 apex gx:7..11, gy:-1..1) ---
    def('b099', 4, 10, 7, 0, ['b098'], '🌟', '光之法则', 1.6e8, 5.5, 8e6, 1e8, 1.6e6,
      { type: 'global_speed', val: 0.09, label: '第一道光：为本层速度池 +9% 速度（扩建递减）' },
      '“要有光。”——你轻声写下第一行创世代码，黑暗边界随之确立。'),
    def('b100', 4, 10, 8, 0, ['b099'], '🧬', '生命蓝图', 1.5e9, 6.0, 7e7, 9e8, 1.4e7,
      { type: 'global_mult', mode: 'mul', val: 1.6, label: '演化之种：为本层光环池 +60% 产出（扩建递减）' },
      '将自主繁衍与好奇心编码进双螺旋结构，静候它们在千万年后抬头望天。'),
    def('b101', 4, 10, 8, -1, ['b100'], '🔥', '灵魂火花', 1.4e10, 6.0, 6e8, 8.5e9, 1.2e8,
      { type: 'crit', chance: 0.35, mult: 5, label: '觉醒瞬间：35% 概率 ×5 暴击' },
      '赋予物质聚合体以“自我”的概念——从此宇宙拥有了观测自己的眼睛。'),
    def('b102', 4, 10, 8, 1, ['b100'], '🎨', '星辰画笔', 1.4e10, 6.0, 6.2e8, 8.5e9, 1.24e8,
      { type: 'surge', chance: 0.3, mult: 4, refund: 0.45, label: '挥毫银河：30% 概率 ×4 并返还 45%' },
      '笔尖轻点，旋涡星系与彩色星云便在新生天幕上绽放。'),
    def('b103', 4, 10, 9, 0, ['b101', 'b102'], '🌊', '时间之河', 1.3e11, 5.5, 5.5e9, 8e10, 1.1e9,
      { type: 'global_speed', val: 0.1, label: '川流不息：为本层速度池 +10% 速度（扩建递减）' },
      '放开手让单向流动的时间开始奔涌，历史与未来第一次有了重量。'),
    def('b104', 4, 10, 9, -1, ['b103'], '⚖️', '因果律引擎', 1.2e12, 6.0, 5e10, 7.5e11, 1e10,
      { type: 'global_mult', mode: 'mul', val: 1.75, label: '万物有因：为本层光环池 +75% 产出（扩建递减）' },
      '每一次微小的选择都会在遥远星系掀起蝴蝶风暴，剧本自行生长。'),
    def('b105', 4, 10, 9, 1, ['b103'], '📖', '宇宙编年史', 1.1e13, 6.5, 4.6e11, 7e12, 9.2e10,
      { type: 'synergy', target: 'b104', perCount: 0.3, label: '全史铭刻：每座【因果律引擎】使其 +30%' },
      '从单细胞跃出温热海底，到赛博都市点亮夜空，所有故事被谱写成诗。'),
    def('b106', 4, 10, 10, -1, ['b104'], '🔮', '微缩世界沙盒', 1e14, 6.0, 4.5e12, 6.5e13, 9e11,
      { type: 'global_mult', mode: 'mul', val: 1.9, label: '箱庭造物：为本层光环池 +90% 产出（扩建递减）' },
      '掌心水晶球里躺着一座刚刚点燃第一堆篝火的原始方块世界。'),
    def('b107', 4, 10, 10, 1, ['b105'], '👆', '原初指尖', 1e15, 5.0, 4.8e13, 6e14, 9.6e12,
      { type: 'global_mult', mode: 'mul', val: 2.2, label: '闭环奇点：为本层光环池 +120% 产出（扩建递减），并强化最初的点击！' },
      '你突然认出那个黑暗虚空中的原初方块——那正是你向新宇宙落下的第一根指尖。'),
    def('b108', 4, 10, 11, 0, ['b106', 'b107'], '👑', '高维创世神座', 1e16, 4.0, 5e14, 6e15, 1e14,
      { type: 'final_capstone', label: '第 108 格 · 终局奇观：高维与凡世完成永恒闭环，全维度自动演化！' },
      '108 块基石尽数点亮。从一棵倒下的原木到无数个新生宇宙，你既是造物主，亦是最初的旅人。')
  ];

  const BLOCKS = {};
  const BLOCK_LIST = [];
  const BLOCKS_BY_LAYER = { 1: [], 2: [], 3: [], 4: [] };
  for (const b of RAW_BLOCKS) {
    BLOCKS[b.id] = b;
    BLOCK_LIST.push(b);
    if (BLOCKS_BY_LAYER[b.layer]) BLOCKS_BY_LAYER[b.layer].push(b);
  }

  // Disciplined slow-burn idle curve (~1-2h per layer, preserving b001 & b002 exact)
  function roundCurve(val) {
    if (val < 10) return Math.round(val);
    if (val < 50) return Math.round(val / 5) * 5;
    if (val < 200) return Math.round(val / 10) * 10;
    if (val < 1000) return Math.round(val / 50) * 50;
    const exp = Math.floor(Math.log10(val));
    const m = Math.round((val / Math.pow(10, exp)) * 10) / 10;
    return Number(m.toFixed(1) + 'e' + exp);
  }

  const LAYER_CURVES = {
    1: { costRatio: 4.55, yieldRatio: 3.65, firstCost: 500, firstYield: 25, collapseMul: 30 },
    2: { costRatio: 6.45, yieldRatio: 4.55, firstCost: 100, firstYield: 3,  collapseMul: 45 },
    3: { costRatio: 7.15, yieldRatio: 4.85, firstCost: 200, firstYield: 3,  collapseMul: 55 },
    4: { costRatio: 7.75, yieldRatio: 5.10, firstCost: 450, firstYield: 3,  collapseMul: 1 }
  };

  for (let lid = 1; lid <= 4; lid++) {
    const cfg = LAYER_CURVES[lid];
    const list = BLOCKS_BY_LAYER[lid];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.id === 'b001' || b.id === 'b002') continue;
      const k = lid === 1 ? (i - 2) : i; // b003 -> k=0, b043 -> k=0
      const c = roundCurve(cfg.firstCost * Math.pow(cfg.costRatio, k));
      const y = roundCurve(cfg.firstYield * Math.pow(cfg.yieldRatio, k));
      b.baseCost = c;
      b.baseYield = y;
      b.upgradeBase = roundCurve(Math.max(10, c * 0.25));
      b.upgradeDelta = roundCurve(Math.max(1, y * 0.25));
    }
    const last = list[list.length - 1];
    const lDef = LAYERS[lid - 1];
    if (lDef.collapseTarget && last) {
      const tgt = last.baseCost * cfg.collapseMul;
      const exp = Math.floor(Math.log10(tgt));
      const m = tgt / Math.pow(10, exp);
      lDef.collapseTarget = m.toFixed(1) + 'e' + exp;
    }
  }

  // Slot index runs left to right within each row, from top to bottom.
  const SLOT_COORDS = [
    { gx: -2, gy: -2 }, { gx: -1, gy: -2 },
    { gx: -2, gy: -1 }, { gx: -1, gy: -1 },
    { gx: -2, gy:  0 }, { gx: -1, gy:  0 },
    { gx: -2, gy:  1 }, { gx: -1, gy:  1 },
    { gx: -2, gy:  2 }, { gx: -1, gy:  2 }
  ];

  // Keys are child layers. Rates use the child's currency and slot fees use the parent's currency.
  // Reference rates track the LAYER_CURVES capstone and local auras around first unlock.
  // Direct income is the parent's currency per second at weight 1; a live slot pays S(u) of it.
  // Each penetration route adds min(maxBonus, weight * min(capacity, solidCount + liveWeight)).
  const LAYER_SOLIDIFY_CFG = {
    1: {
      rRef: 5e23,
      solidThreshold: 3.8e23,
      capstoneId: 'b042',
      directIncomePerSlot: 0.1,
      slotOpenCosts: [0, 5, 25, 45, 70, 100, 135, 180, 230, 290],
      penetration: {
        2: { weight: 0.04, capacity: 20, maxBonus: 0.8 },
        3: { weight: 0.004, capacity: 125, maxBonus: 0.5 },
        4: { weight: 0.0005, capacity: 600, maxBonus: 0.3 }
      }
    },
    2: {
      rRef: 5e15,
      solidThreshold: 4e15,
      capstoneId: 'b066',
      directIncomePerSlot: 0.2,
      slotOpenCosts: [0, 10, 50, 90, 140, 200, 270, 360, 460, 580],
      penetration: {
        3: { weight: 0.05, capacity: 20, maxBonus: 1 },
        4: { weight: 0.005, capacity: 100, maxBonus: 0.5 }
      }
    },
    3: {
      rRef: 1.2e15,
      solidThreshold: 9e14,
      capstoneId: 'b088',
      directIncomePerSlot: 0.45,
      slotOpenCosts: [0, 25, 110, 200, 315, 450, 610, 810, 1040, 1305],
      penetration: {
        4: { weight: 0.06, capacity: 20, maxBonus: 1.2 }
      }
    }
  };

  // Keep the implementation plan's names available to other Wave 1 modules.
  for (const cfg of Object.values(LAYER_SOLIDIFY_CFG)) {
    cfg.directIncomePerSec = cfg.directIncomePerSlot;
    cfg.penetrationWeights = cfg.penetration;
  }

  const CORE_AUTO_GRANTS = { auto_click: true, auto_upgrade: true, auto_expand: true };
  const FRONTIER_AUTO_GRANTS = { ...CORE_AUTO_GRANTS, auto_unlock: true };
  const BOOSTED_AUTO_GRANTS = { ...FRONTIER_AUTO_GRANTS, hyper_boost: true };
  const SOLIDIFY_AUTO_GRANTS = { ...BOOSTED_AUTO_GRANTS, auto_solidify: true };

  // Select the highest matching ordinal and slot breakpoints for the child's parent.
  // An unlocked endgame rule takes precedence. Global automation applies to existing
  // live children of the source layer and to newly opened slots once they exist.
  // Multiply speedMult by metaSpeedMult for total acceleration.
  const AUTO_ORDINAL_STAGES = [
    {
      minOrdinal: 1,
      slots: [
        { minSlotIdx: 0, stage: 0, grants: {}, speedMult: 1, metaSpeedMult: 1, freeLevel: 0, freeCount: 0 },
        { minSlotIdx: 1, stage: 1, grants: CORE_AUTO_GRANTS, speedMult: 2.5, metaSpeedMult: 1, freeLevel: 5, freeCount: 0 },
        { minSlotIdx: 2, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 4, metaSpeedMult: 1, freeLevel: 10, freeCount: 1, requiresAuthorization: true },
        { minSlotIdx: 3, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 6, metaSpeedMult: 1, freeLevel: 12, freeCount: 1, requiresAuthorization: true },
        { minSlotIdx: 4, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 8, metaSpeedMult: 1, freeLevel: 15, freeCount: 1, requiresAuthorization: true },
        { minSlotIdx: 5, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 10, metaSpeedMult: 1, freeLevel: 18, freeCount: 2, requiresAuthorization: true },
        { minSlotIdx: 6, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 13, metaSpeedMult: 1, freeLevel: 20, freeCount: 2, requiresAuthorization: true },
        { minSlotIdx: 7, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 16, metaSpeedMult: 1, freeLevel: 25, freeCount: 2, requiresAuthorization: true },
        { minSlotIdx: 8, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 20, metaSpeedMult: 1, freeLevel: 30, freeCount: 3, requiresAuthorization: true },
        { minSlotIdx: 9, stage: 2, grants: FRONTIER_AUTO_GRANTS, speedMult: 24, metaSpeedMult: 1, freeLevel: 35, freeCount: 3, requiresAuthorization: true }
      ]
    },
    {
      minOrdinal: 2,
      slots: [
        { minSlotIdx: 0, stage: 2, grants: BOOSTED_AUTO_GRANTS, speedMult: 10, metaSpeedMult: 2, freeLevel: 15, freeCount: 1, requiresAuthorization: true, targetDurationSec: 300 },
        { minSlotIdx: 1, stage: 2, grants: BOOSTED_AUTO_GRANTS, speedMult: 16, metaSpeedMult: 2, freeLevel: 25, freeCount: 2, requiresAuthorization: true, targetDurationSec: 60 },
        { minSlotIdx: 2, stage: 3, grants: SOLIDIFY_AUTO_GRANTS, speedMult: 24, metaSpeedMult: 2, freeLevel: 35, freeCount: 3, autoSolidifyAfterSec: 20 }
      ]
    },
    {
      minOrdinal: 3,
      slots: [
        { minSlotIdx: 0, stage: 4, grants: SOLIDIFY_AUTO_GRANTS, speedMult: 24, metaSpeedMult: 3, freeLevel: 35, freeCount: 3, autoSolidifyAfterSec: 3, globalAutoSolidify: true }
      ]
    }
  ];

  const AUTO_STAGES = {
    2: { sourceLayer: 1, ordinalStages: AUTO_ORDINAL_STAGES },
    3: { sourceLayer: 2, ordinalStages: AUTO_ORDINAL_STAGES },
    4: {
      sourceLayer: 3,
      ordinalStages: AUTO_ORDINAL_STAGES,
      endgame: { requiresBlock: 'b098', ...AUTO_ORDINAL_STAGES[2].slots[0] }
    }
  };

  // Build children adjacency for each block (including civ origin blocks -> their layer's first block)
  const CHILDREN = {};
  for (const key of Object.keys(CIV_BLOCKS)) {
    CHILDREN[key] = [];
  }
  for (const b of BLOCK_LIST) {
    CHILDREN[b.id] = [];
  }
  for (const b of BLOCK_LIST) {
    for (const pid of b.parents) {
      if (CHILDREN[pid]) CHILDREN[pid].push(b.id);
    }
  }

  HB.LAYERS = LAYERS;
  HB.ERAS = ERAS;
  HB.CIV_BLOCKS = CIV_BLOCKS;
  HB.CONVERGENCE_TECHS = CONVERGENCE_TECHS;
  HB.BLOCKS = BLOCKS;
  HB.BLOCK_LIST = BLOCK_LIST;
  HB.BLOCKS_BY_LAYER = BLOCKS_BY_LAYER;
  HB.CHILDREN = CHILDREN;
  HB.SLOT_COORDS = SLOT_COORDS;
  HB.LAYER_SOLIDIFY_CFG = LAYER_SOLIDIFY_CFG;
  HB.AUTO_STAGES = AUTO_STAGES;
})(typeof window !== 'undefined' ? window : globalThis);
