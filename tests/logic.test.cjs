const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(new URL('../jobflow.user.js', 'file://' + __filename), 'utf8');
// Exercise the actual function definitions without launching the UI or browser.
const prefix = source.split("const sleep=ms=>")[0];
assert.notEqual(prefix, source);
const context = vm.createContext({});
vm.runInContext(prefix + '\n globalThis.api={compile,norm,jobKey};})();', context);
const {compile, norm, jobKey} = context.api;

test('AND allows words in either order and ignores case / spaces', () => {
  const match = compile('AI+产品经理');
  assert.equal(match('高级 AI 智能体产品经理'), true);
  assert.equal(match('产品经理（ai方向）'), true);
  assert.equal(match('AI 工程师'), false);
});
test('grouped OR + AND', () => {
  const match = compile('(AI|Agent|智能体)+产品经理');
  assert.equal(match('Agent 产品经理'), true);
  assert.equal(match('智能体应用产品经理'), true);
  assert.equal(match('产品经理'), false);
});
test('comma and newline are OR', () => {
  const match = compile('外包,派遣\n销售');
  assert.equal(match('劳务派遣'), true);
  assert.equal(match('外包项目'), true);
  assert.equal(match('企业销售'), true);
  assert.equal(match('正式产品经理'), false);
});
test('AND takes precedence over OR', () => {
  const match = compile('AI|Agent+产品经理');
  assert.equal(match('AI工程师'), true);
  assert.equal(match('Agent工程师'), false);
});
test('empty and malformed expression handling', () => {
  assert.equal(compile(' '), null);
  for (const rule of ['AI+', '(AI|Agent', 'AI||Agent', '+AI', 'AI)']) {
    assert.throws(() => compile(rule));
  }
});
test('full width normalization', () => {
  assert.equal(norm('ＡＩ  产品经理'), 'ai产品经理');
});
function card(attrs={}, href='', values={}) {
  return {
    matches: () => Object.keys(attrs).length>0,
    getAttribute: key=>attrs[key]||null,
    querySelector: key=> values[key] ? {innerText: values[key]} : null,
    querySelectorAll: ()=>href ? [{getAttribute:()=>href}] : []
  };
}
test('job identifier preferred over title', () => {
  assert.equal(jobKey(card({'data-job-id':'abc123'}),'同名岗位','甲'), 'id:abc123');
  assert.equal(jobKey(card({},'/job_detail/abc123.html?x=1'),'同名岗位','乙'), 'id:abc123');
});
test('fallback distinguishes same-title companies', () => {
  assert.notEqual(jobKey(card(),'AI产品经理','甲公司'), jobKey(card(),'AI产品经理','乙公司'));
});
test('fallback cannot guarantee same-title identities', () => {
  assert.equal(jobKey(card(),'AI产品经理','甲公司'),jobKey(card(),'AI 产品经理','甲公司'));
});
