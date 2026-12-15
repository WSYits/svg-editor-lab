import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, basename, join, resolve } from 'node:path';
import { API } from 'typescript/unstable/sync';
import { SyntaxKind as K } from 'typescript/unstable/ast';
import ts from 'typescript/package.json' with { type: 'json' };

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const revision = ref => git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
const [from = 'final', to = 'HEAD'] = process.argv.slice(2);
const version = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');
const functions = new Set([K.Constructor, K.MethodDeclaration, K.GetAccessor, K.SetAccessor,
  K.FunctionDeclaration, K.FunctionExpression, K.ArrowFunction]);
const decisions = new Set([K.IfStatement, K.ForStatement, K.ForInStatement, K.ForOfStatement,
  K.WhileStatement, K.DoStatement, K.CaseClause, K.CatchClause, K.ConditionalExpression]);
const logical = new Set([K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken]);

function complexity(file) {
  let count = 0;
  function visit(node) {
    if ((functions.has(node.kind) && node.body) || decisions.has(node.kind) ||
      (node.kind === K.BinaryExpression && logical.has(node.operatorToken.kind))) count++;
    node.forEachChild(visit);
  }
  visit(file);
  return count;
}

const roles = {
  main: '启动 CLI', defaults: '组装内置能力与选择加载模式', PluginLoader: '解析清单与加载模块',
  PluginManifest: '比对贡献集合', PluginHost: '激活插件与发布注册表', RegistrationTransaction: '暂存及校验注册',
  CommandDispatcher: '分词、命令门禁和分发', Presenter: '格式化输出与组合标签', Repl: '终端会话循环',
  Tokenizer: '命令词法分析', CommandOutput: '展示数据契约', EditorService: '协调编辑、查询与 IO 事务',
  EditorSession: '隔离文档及保存路径', HistoryManager: '撤销与重做栈', EditRequests: '构造编辑请求',
  decimal: '解析十进制数', CommandResult: '编辑反馈', DocumentIoResult: '读写反馈', QueryView: '只读查询投影',
  Shape: '图形与公共样式', ShapeFactory: '图形描述与构造', ContainerShape: '容器约束与组合变换',
  PreservedAttributes: '验证保留属性', SvgDocument: '画布与文档树', TreeOwnership: '树归属与结构操作',
  SvgCodec: '安全解析和序列化 SVG', Registry: '有序注册快照', synchronous: '拒绝异步回调结果',
  ConsoleTerminal: '控制台适配', Terminal: '终端契约', FileStore: '文件访问契约', LocalFileStore: '本地文件读写',
  StatsCommand: '按树顺序统计叶子类型及容器', DirCommand: '分组排序并展示当前目录',
  DirectoryReader: '目录项及读取契约', NodeDirectoryAdapter: '将 Node Dirent 转换为目录项',
  BoxAttributeHandler: '转发框体填充和标题设置', BoxProvider: '构造复合子树与转换 SVG 分组',
  BoxShape: '保护必要部件并深克隆', BoxTypeLabel: '标注真实复合框类型',
  ModifiedStarDecorator: '比较保存基线并传播星号',
  BuiltinProvider: '内置图形创建与 SVG 转换', BuiltinCommand: '内置命令参数与执行',
};
function classify(path) {
  const name = basename(path, '.ts');
  if (!/^(src|plugins)\//.test(path)) return ['VSCode', name + ' 扩展模块'];
  const group = path === 'src/main.ts' || path.startsWith('src/host/') ? '装配处'
    : path.startsWith('plugins/') ? '插件' : '内核';
  const role = roles[name] ?? (path.startsWith('src/extensions/') ? (name === 'index' ? '公开 API' : name + ' 扩展契约')
    : path.includes('/commands/') ? name + ' 编辑操作'
    : name.endsWith('Shape') ? name + ' 图形行为'
    : name === 'index' ? basename(dirname(path)) + ' 激活与注册' : name + ' 插件实现');
  return [group, role];
}

function snapshot(sha) {
  const paths = git('ls-tree', '-rz', '--name-only', sha).split('\0').filter(p =>
    /^(src|plugins|vscode[^/]*|[^/]*-vscode)\/.*\.ts$/i.test(p) &&
    !/(^|\/)(dist|build|node_modules|out|tests?|__tests__|test-probe)\/|\.(test|spec|d)\.ts$/.test(p));
  if (!paths.includes('src/main.ts')) throw Error('missing CLI sources');
  mkdirSync('dist', { recursive: true });
  const root = mkdtempSync(resolve('dist/metrics-'));
  const api = new API();
  try {
    const config = join(root, 'tsconfig.json');
    writeFileSync(config, JSON.stringify({ files: paths, compilerOptions: { noResolve: true, types: [] } }));
    for (const path of paths) {
      const file = join(root, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, git('show', sha + ':' + path));
    }
    const program = api.updateSnapshot({ openProject: config }).getProject(config).program;
    return new Map(paths.map(path => {
      const file = program.getSourceFile(join(root, path));
      if (!file) throw Error('cannot parse ' + path);
      const [group, role] = classify(path);
      return [path, { group, role, loc: file.text.split(/\r?\n/).filter(s => s.trim()).length, cc: complexity(file) }];
    }));
  } finally {
    api.close();
    rmSync(root, { recursive: true, force: true });
  }
}
const a = revision(from), b = revision(to);
const before = snapshot(a), after = snapshot(b);
const delta = n => n > 0 ? '+' + n : String(n);
function totals(files, group) {
  const rows = [...files.values()].filter(r => group === 'CLI' ? r.group !== 'VSCode' : r.group === group);
  const sum = field => rows.reduce((n, r) => n + r[field], 0);
  return [rows.length, sum('loc'), sum('cc')];
}
console.log(`# CLI 框架度量

仅统计 Git 提交。复算命令为 \`node scripts/metrics.mjs ${a} ${b}\`。
脚本 SHA-256 为 \`${version}\`，Node ${process.version}，TypeScript ${ts.version}。

统计 src 与 plugins 的 .ts 文件，src/main.ts 和 src/host 为装配处，plugins 为插件，其他 src 为内核。
排除声明、测试、test-probe、依赖、构建目录和非 TS 文件。VSCode 单列（顶层 vscode* 或 *-vscode 目录，零表示未发现匹配源码）。
LOC 为非空物理行，含注释。圈复杂度 CC 按 TS AST 累加，每个有函数体的函数、方法、构造器、访问器、箭头函数计 1，
每个 if、循环、非 default case、catch、条件表达式及二元 &&、||、?? 各加 1，含模块顶层分支。类型声明无基础分。

|范围|文件数 前→后|LOC 前→后|ΔLOC|CC 前→后|ΔCC|
|---|---:|---:|---:|---:|---:|`);
for (const group of ['内核', '装配处', '插件', 'CLI', 'VSCode']) {
  const [n,l,c] = totals(before, group), [m,k,d] = totals(after, group);
  console.log(`|${group}|${n}→${m}|${l}→${k}|${delta(k-l)}|${c}→${d}|${delta(d-c)}|`);
}
console.log('\n|文件|分类|职责|LOC 前→后|CC 前→后|ΔCC|\n|---|---|---|---:|---:|---:|');
for (const path of [...new Set([...before.keys(), ...after.keys()])].sort()) {
  const x = before.get(path), y = after.get(path);
  const { group, role } = y ?? x;
  console.log(`|${path}|${group}|${role}|${x?.loc ?? 0}→${y?.loc ?? 0}|${x?.cc ?? 0}→${y?.cc ?? 0}|${delta((y?.cc ?? 0)-(x?.cc ?? 0))}|`);
}
