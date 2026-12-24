// Compila o app -> app.js (JSX para React.createElement) sem dependências externas no navegador.
// Os módulos fonte/NN-*.jsx (em ordem de nome: plano, internato, sincronização, telas, cartões...) viram um só
// módulo, como um arquivo só: tudo divide o mesmo escopo. fsrs.js (ts-fsrs, MIT) entra antes, como está.
const fs = require('fs');
let ts;
try { ts = require('typescript'); } catch { ts = require('/home/claude/.npm-global/lib/node_modules/typescript'); }
const ler = (n) => fs.readFileSync(__dirname + '/' + n, 'utf8');
const RENDER = 'ReactDOM.createRoot(document.getElementById("raiz")).render(<Protecao><App /></Protecao>);';
const MODULOS = fs.readdirSync(__dirname).filter((f) => /^\d\d-[a-z0-9-]+\.jsx$/.test(f)).sort();
if (!MODULOS.length) { console.error('nenhum módulo fonte/NN-*.jsx'); process.exit(1); }
const src = MODULOS.map((f) => ler(f).trimEnd()).join('\n') + '\n\n' + RENDER + '\n';
module.exports = { MODULOS, RENDER };
if (require.main !== module) return;
const out = ts.transpileModule(src, {
  fileName: 'app.jsx', reportDiagnostics: true,
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, removeComments: false },
});
const diag = (out.diagnostics || []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
if (diag.length) { console.error(diag.join('\n')); process.exit(1); }
const texto = '/* gerado a partir de fonte/NN-*.jsx e fonte/fsrs.js */\n' + ler('fsrs.js') + '\n' + out.outputText;
fs.writeFileSync(__dirname + '/../app.js', texto);
console.log('app.js', texto.length, 'bytes');
// app.min.js: o mesmo código, compactado (é o que a página carrega: abre mais rápido no celular). app.js fica legível,
// para conferir o código e para os testes. Sem o esbuild, app.min.js sai igual ao app.js.
let esbuild = null;
for (const c of ['esbuild', '/opt/npm-tools/node_modules/esbuild', '/home/claude/.npm-global/lib/node_modules/esbuild']) { try { esbuild = require(c); break; } catch { /* próximo */ } }
// (a licença do ts-fsrs, o primeiro comentário do fsrs.js, vai no topo do arquivo compactado)
const licenca = (ler('fsrs.js').match(/^\/\*[\s\S]*?\*\//) || [''])[0];
const min = esbuild ? '/* gerado a partir de fonte/ (app.js compactado) */\n' + licenca + '\n'
  + esbuild.transformSync(texto, { minify: true, format: 'esm', target: 'es2020', legalComments: 'inline' }).code : texto;
fs.writeFileSync(__dirname + '/../app.min.js', min);
console.log('app.min.js', min.length, 'bytes', esbuild ? '' : '(sem esbuild: não compactado)');
