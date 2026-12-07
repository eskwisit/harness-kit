import ts from 'typescript';

export type Doc = { node: ts.Node; name: string; jsdoc: ts.JSDoc | null; params: string[]; returns: boolean; line: number };

const LIFECYCLE = /^ng(OnInit|OnChanges|DoCheck|AfterContentInit|AfterContentChecked|AfterViewInit|AfterViewChecked|OnDestroy)$/;

const isExported = (n: ts.Node) =>
  ts.canHaveModifiers(n) && !!ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

const isHidden = (n: ts.Node) =>
  ts.canHaveModifiers(n) &&
  !!ts.getModifiers(n)?.some((m) => [ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.ProtectedKeyword, ts.SyntaxKind.OverrideKeyword].includes(m.kind));

export function jsdocOf(n: ts.Node): ts.JSDoc | null {
  const docs = (n as ts.Node & { jsDoc?: ts.JSDoc[] }).jsDoc;
  return docs?.at(-1) ?? null;
}

const returnsValue = (n: ts.SignatureDeclaration) => !!n.type && !/^(void|Promise<void>|never)$/.test(n.type.getText());

function entry(source: ts.SourceFile, node: ts.Node, name: string, fn?: ts.SignatureDeclaration): Doc {
  return {
    node,
    name,
    jsdoc: jsdocOf(node),
    params: fn ? fn.parameters.map((p) => p.name.getText()).filter((p) => !p.startsWith('_')) : [],
    returns: fn ? returnsValue(fn) : false,
    line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
  };
}

export function publicApi(source: ts.SourceFile): Doc[] {
  const out: Doc[] = [];
  for (const s of source.statements) {
    if (!isExported(s)) continue;
    if (ts.isFunctionDeclaration(s) && s.name) out.push(entry(source, s, s.name.text, s));
    else if (ts.isClassDeclaration(s) && s.name) out.push(entry(source, s, s.name.text), ...members(source, s));
    else if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEnumDeclaration(s)) out.push(entry(source, s, s.name.text));
    else if (ts.isVariableStatement(s)) out.push(...s.declarationList.declarations.map((d) => entry(source, s, d.name.getText(), arrowOf(d))));
  }
  return out;
}

function arrowOf(d: ts.VariableDeclaration): ts.SignatureDeclaration | undefined {
  const init = d.initializer;
  return init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) ? init : undefined;
}

function members(source: ts.SourceFile, cls: ts.ClassDeclaration): Doc[] {
  return cls.members
    .filter((m): m is ts.MethodDeclaration => ts.isMethodDeclaration(m) && !isHidden(m) && !m.name.getText().startsWith('#'))
    .filter((m) => !LIFECYCLE.test(m.name.getText()))
    .map((m) => entry(source, m, `${cls.name?.text}.${m.name.getText()}`, m));
}

export function attachedJsdoc(source: ts.SourceFile): Set<number> {
  const out = new Set<number>();
  const visit = (n: ts.Node) => {
    const doc = jsdocOf(n);
    const exported = isExported(n) || (!!n.parent && ts.isVariableDeclarationList(n.parent) && isExported(n.parent.parent));
    const member = n.parent && ts.isClassDeclaration(n.parent) && isExported(n.parent) && !isHidden(n);
    if (doc && (exported || member)) out.add(doc.getStart());
    ts.forEachChild(n, visit);
  };
  visit(source);
  return out;
}
