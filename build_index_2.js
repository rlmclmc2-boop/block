const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT_DIR = __dirname;
const SRC_DIR = path.join(ROOT_DIR, 'hyper-block');
const ENTRY_HTML = path.join(SRC_DIR, 'index.html');
const OUTPUT_HTML = path.join(ROOT_DIR, 'index_2.html');
const TARGET_URL = 'https://rlmclmc2-boop.github.io/block/index_2.html';

function isLocalAsset(assetPath) {
  return Boolean(assetPath) && !/^(https?:)?\/\//i.test(assetPath) && !assetPath.startsWith('data:');
}

function inlineStylesheet(html) {
  const replaceCss = (match, href) => {
    if (!isLocalAsset(href)) return match;
    const cssPath = path.resolve(SRC_DIR, href);
    if (!fs.existsSync(cssPath)) {
      throw new Error(`找不到样式文件: ${cssPath}`);
    }
    const cssContent = fs.readFileSync(cssPath, 'utf8').replace(/<\/style/gi, '<\\/style');
    inlineStylesheet.count += 1;
    return `<style>\n${cssContent}\n</style>`;
  };
  inlineStylesheet.count = 0;

  let result = html.replace(
    /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*\/?>/gi,
    replaceCss
  );
  result = result.replace(
    /<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']stylesheet["'][^>]*\/?>/gi,
    replaceCss
  );
  return { html: result, count: inlineStylesheet.count };
}

function build() {
  if (!fs.existsSync(ENTRY_HTML)) {
    throw new Error(`找不到入口文件: ${ENTRY_HTML}`);
  }

  let html = fs.readFileSync(ENTRY_HTML, 'utf8');
  const cssResult = inlineStylesheet(html);
  html = cssResult.html;

  let jsCount = 0;
  // 内联本地脚本，使用回调函数避免 $& / $$ 替换陷阱
  html = html.replace(
    /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (match, src) => {
      if (!isLocalAsset(src)) return match;
      const jsPath = path.resolve(SRC_DIR, src);
      if (!fs.existsSync(jsPath)) {
        throw new Error(`找不到脚本文件: ${jsPath}`);
      }
      const jsContent = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
      jsCount += 1;
      return `<script>\n${jsContent}\n</script>`;
    }
  );

  fs.writeFileSync(OUTPUT_HTML, html, 'utf8');
  const sizeKB = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(2);
  console.log(`[build_index_2] 打包完成: ${OUTPUT_HTML}`);
  console.log(`[build_index_2] 内联 CSS: ${cssResult.count} 个, 内联 JS: ${jsCount} 个, 总体积: ${sizeKB} KB`);
}

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

function runGit(args, options = {}) {
  const { allowFailure = false, inherit = true } = options;
  const res = spawnSync('git', args, {
    cwd: ROOT_DIR,
    stdio: inherit ? 'inherit' : 'pipe',
    encoding: 'utf8',
  });
  if (res.error) {
    throw new Error(`无法启动 git（请确认已安装 Git 并加入 PATH）: ${res.error.message}`);
  }
  if (!allowFailure && res.status !== 0) {
    throw new Error(`git ${args.join(' ')} 执行失败，退出码 ${res.status}`);
  }
  return res;
}

function copyToClipboard(text) {
  const res = spawnSync('clip', [], {
    cwd: ROOT_DIR,
    input: text,
    encoding: 'utf8',
  });
  return !res.error && res.status === 0;
}

function deploy() {
  console.log('==================================================');
  console.log('  HYPER-BLOCK 一键打包并上传 index_2.html');
  console.log('==================================================\n');

  console.log('[1/4] 正在打包 hyper-block -> index_2.html ...');
  build();

  console.log('\n[2/4] 仅暂存 index_2.html（保留远程原有 index.html）...');
  runGit(['add', '--', 'index_2.html']);

  console.log('\n[3/4] 检查变更并提交推送到 origin main ...');
  const diffRes = runGit(['diff', '--cached', '--quiet', '--', 'index_2.html'], {
    allowFailure: true,
    inherit: false,
  });

  if (diffRes.status === 1) {
    const ts = formatTimestamp();
    runGit(['commit', '-m', `Deploy index_2 ${ts}`]);
  } else if (diffRes.status === 0) {
    console.log('[提示] index_2.html 无新改动，跳过 commit，直接同步推送状态...');
  } else {
    throw new Error(`git diff 检查失败，退出码 ${diffRes.status}`);
  }

  runGit(['push', 'origin', 'main']);

  console.log('\n[4/4] 上传完成！可直接运行的 GitHub Pages 网址：');
  console.log(TARGET_URL);
  if (copyToClipboard(TARGET_URL)) {
    console.log('（网址已自动复制到剪贴板，GitHub Pages 部署通常需 15~45 秒生效）');
  } else {
    console.log('（请手动复制上方网址，GitHub Pages 部署通常需 15~45 秒生效）');
  }
}

try {
  const isDeploy = process.argv.includes('--deploy');
  if (isDeploy) {
    deploy();
  } else {
    build();
  }
} catch (err) {
  console.error('\n[错误]', err.message);
  process.exit(1);
}
