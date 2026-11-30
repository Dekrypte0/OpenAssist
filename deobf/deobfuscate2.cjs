#!/usr/bin/env node
/*
 * Chess Assist — deobfuscator v2 (memory-light).
 * Constant-folds pure acyclic expressions, normalizes bracket access, prunes
 * literal branches — using a plain recursive AST walk instead of @babel/traverse
 * (whose NodePath caches blow up on megabytes of minified code).
 *
 * Safe by construction: only folds literals, operators and literal-only
 * constructs. Never evaluates calls (Math.random() etc. stay untouched).
 */
'use strict';
const fs = require('fs');
const parser = require('@babel/parser');
const generate = require('@babel/generator').default;
const t = require('@babel/types');

const [, , inFile, outFile] = process.argv;
let src = fs.readFileSync(inFile, 'utf8');
if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);

console.log('[1/4] parsing', inFile, '(' + src.length + ' chars)');
const ast = parser.parse(src, {
  sourceType: 'script',
  allowReturnOutsideFunction: true,
  allowAwaitOutsideFunction: true,
  allowSuperOutsideMethod: true,
  errorRecovery: false,
});

const stats = { folded: 0, dots: 0, branches: 0 };
const REMOVE = Symbol('remove');
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/* ---------- constant evaluation (literals + operators only) ---------- */
function constOf(n) {
  if (!n) return { ok: false };
  switch (n.type) {
    case 'NumericLiteral':
    case 'StringLiteral':
    case 'BooleanLiteral':
      return { ok: true, v: n.value };
    case 'NullLiteral':
      return { ok: true, v: null };
    case 'Identifier':
      if (n.name === 'undefined') return { ok: true, v: undefined };
      return { ok: false };
    case 'UnaryExpression': {
      if (n.operator === 'delete' || n.operator === 'throw') return { ok: false };
      const a = constOf(n.argument);
      if (!a.ok) return { ok: false };
      try {
        if (n.operator === '!') return { ok: true, v: !a.v };
        if (n.operator === '-') return { ok: true, v: -a.v };
        if (n.operator === '+') return { ok: true, v: +a.v };
        if (n.operator === '~') return { ok: true, v: ~a.v };
        if (n.operator === 'void') return { ok: true, v: undefined };
        if (n.operator === 'typeof') return { ok: true, v: typeof a.v };
      } catch (e) { return { ok: false }; }
      return { ok: false };
    }
    case 'BinaryExpression': {
      if (n.left.type === 'PrivateName' || n.right.type === 'PrivateName') return { ok: false };
      const a = constOf(n.left);
      if (!a.ok) return { ok: false };
      const b = constOf(n.right);
      if (!b.ok) return { ok: false };
      try {
        let v;
        switch (n.operator) {
          case '+': v = a.v + b.v; break;
          case '-': v = a.v - b.v; break;
          case '*': v = a.v * b.v; break;
          case '/': v = a.v / b.v; break;
          case '%': v = a.v % b.v; break;
          case '**': v = a.v ** b.v; break;
          case '<<': v = a.v << b.v; break;
          case '>>': v = a.v >> b.v; break;
          case '>>>': v = a.v >>> b.v; break;
          case '&': v = a.v & b.v; break;
          case '|': v = a.v | b.v; break;
          case '^': v = a.v ^ b.v; break;
          case '==': v = a.v == b.v; break;
          case '===': v = a.v === b.v; break;
          case '!=': v = a.v != b.v; break;
          case '!==': v = a.v !== b.v; break;
          case '<': v = a.v < b.v; break;
          case '>': v = a.v > b.v; break;
          case '<=': v = a.v <= b.v; break;
          case '>=': v = a.v >= b.v; break;
          default: return { ok: false };
        }
        if (typeof v === 'number' && !isFinite(v)) return { ok: false };
        if (typeof v === 'string' && v.length > 2_000_000) return { ok: false };
        return { ok: true, v };
      } catch (e) { return { ok: false }; }
    }
    case 'TemplateLiteral': {
      if (n.expressions.length !== 0) return { ok: false };
      const cooked = n.quasis.map((q) => (q.value.cooked === undefined ? q.value.raw : q.value.cooked)).join('');
      return { ok: true, v: cooked };
    }
    default:
      return { ok: false };
  }
}

/* ---------- node simplification, post-order ---------- */
function simplify(n) {
  if (!n || !n.type) return;
  switch (n.type) {
    case 'UnaryExpression': {
      if (n.operator === '!') {
        // !![] / ![] patterns
        const a = n.argument;
        if (a.type === 'ArrayExpression' && a.elements.length === 0) {
          n.argument = t.booleanLiteral(true); // ![] was folded by constOf below anyway
        }
      }
      const c = constOf(n);
      if (c.ok) { stats.folded++; return t.valueToNode(c.v); }
      return;
    }
    case 'BinaryExpression':
    case 'LogicalExpression': {
      const c = constOf(n);
      if (c.ok) { stats.folded++; return t.valueToNode(c.v); }
      if (n.type === 'LogicalExpression') {
        const l = constOf(n.left);
        if (l.ok) {
          stats.branches++;
          if (n.operator === '&&') return l.v ? n.right : n.left;
          if (n.operator === '||') return l.v ? n.left : n.right;
          if (n.operator === '??') return l.v !== null && l.v !== undefined ? n.left : n.right;
        }
      }
      return;
    }
    case 'ConditionalExpression': {
      const c = constOf(n.test);
      if (c.ok) { stats.branches++; return c.v ? n.consequent : n.alternate; }
      return;
    }
    case 'IfStatement': {
      const c = constOf(n.test);
      if (!c.ok) return;
      stats.branches++;
      if (c.v) return n.consequent || REMOVE;
      return n.alternate || REMOVE;
    }
    case 'WhileStatement':
    case 'ForStatement': {
      const c = n.test ? constOf(n.test) : { ok: true, v: true };
      // for(;;) keeps test null; do not remove infinite loops
      if (n.type === 'WhileStatement' && c.ok && !c.v) return REMOVE;
      return;
    }
    case 'MemberExpression':
    case 'OptionalMemberExpression': {
      if (n.computed && n.property && n.property.type === 'StringLiteral' && IDENT.test(n.property.value)) {
        n.property = t.identifier(n.property.value);
        n.computed = false;
        stats.dots++;
      }
      return;
    }
    case 'ObjectProperty': {
      if (n.computed && n.key && n.key.type === 'StringLiteral' && IDENT.test(n.key.value)) {
        n.key = t.identifier(n.key.value);
        n.computed = false;
        stats.dots++;
      }
      return;
    }
    case 'NumericLiteral': {
      if (n.extra) delete n.extra;
      return;
    }
    default:
      return;
  }
}

/* ---------- recursive walk ---------- */
function walkNode(n) {
  if (!n || typeof n.type !== 'string') return n;
  const keys = t.VISITOR_KEYS[n.type];
  if (keys) {
    for (const k of keys) {
      const child = n[k];
      if (!child) continue;
      if (Array.isArray(child)) {
        for (let i = 0; i < child.length; i++) {
          const c = child[i];
          if (!c || typeof c.type !== 'string') continue;
          const r = walkNode(c);
          if (r === REMOVE) { child.splice(i, 1); i--; }
          else if (r && r !== c) child[i] = r;
        }
      } else if (typeof child.type === 'string') {
        const r = walkNode(child);
        if (r === REMOVE) {
          // statement slot: substitute an empty statement to keep grammar valid
          n[k] = t.emptyStatement();
        } else if (r && r !== child) {
          n[k] = r;
        }
      }
    }
  }
  const repl = simplify(n);
  return repl === undefined ? n : repl;
}

console.log('[2/4] walking + folding');
walkNode(ast);

console.log('[3/4] generating');
let out;
try {
  out = generate(ast, { comments: true, compact: false, concise: false, jsescOption: { minimal: true } }, src).code;
} catch (e) {
  console.error('generation failed with comments, retrying without:', e.message);
  out = generate(ast, { comments: false, compact: false }, src).code;
}
console.log('[4/4] writing', outFile);
const banner = '/* Deobfuscated from ' + inFile + ' (constant folding + property normalization). */\n';
fs.writeFileSync(outFile, banner + out, 'utf8');
console.log('done. folded=' + stats.folded + ' dots=' + stats.dots + ' branches=' + stats.branches + ' outChars=' + out.length);
