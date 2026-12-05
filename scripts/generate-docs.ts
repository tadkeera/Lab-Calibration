/**
 * Generates the reference documentation from the single sources of truth in code.
 *
 * Run with:  npm run docs:generate
 *
 * The generated files must not be edited by hand; change the source modules and run
 * the generator again.
 *
 * - `docs/calibration-methods.md` — the nine tests: inputs, measurement structure,
 *   every calculated value with its formula, the graphs and the seeded criteria.
 *   The formulas are the ones the engine actually executes: the generator runs each
 *   module on the test fixtures and reads the parameters it returns.
 * - `docs/database-schema.md` — every store of the IndexedDB database with its
 *   indexes and every field of the stored record, read from the TypeScript types.
 * - `docs/requirements-and-ambiguity-register.md` — the open laboratory decisions.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { DB_NAME, DB_SCHEMA_VERSION, SEED_VERSION } from '@/core/config/app';
import { SCHEMA_V1, type DatabaseTables } from '@/core/db/schema';
import { TEST_MODULES } from '@/domain/calibration/engine/registry';
import {
  ENGINE_VERSION,
  type CalculatedParameter,
  type NumericBounds,
  type TestModule,
} from '@/domain/calibration/engine/types';
import { HPLC_TEST_DEFINITIONS } from '@/domain/calibration/testDefinitions';
import { AMBIGUITY_REGISTER } from '@/domain/criteria/ambiguityRegister';
import { CRITERIA_SEED } from '@/domain/criteria/seed';
import type { AcceptanceCriterion, ComparisonOperator } from '@/domain/criteria/types';
import { validTestData } from '@/test/hplcData';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docsDirectory = path.join(projectRoot, 'docs');

const SYMBOLS: Record<Exclude<ComparisonOperator, 'BETWEEN'>, string> = {
  LTE: '≤',
  GTE: '≥',
  LT: '<',
  GT: '>',
};

/** Renders text for a Markdown table cell. */
function cell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return String(value)
    .replace(/\|/g, '\\|')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

function table(header: string[], rows: string[][]): string {
  const widths = header.map((title, column) =>
    Math.max(title.length, ...rows.map((row) => (row[column] ?? '').length), 3),
  );
  const line = (values: string[]): string =>
    `| ${values.map((value, column) => value.padEnd(widths[column] as number)).join(' | ')} |`;
  return [
    line(header),
    `| ${widths.map((width) => '-'.repeat(width)).join(' | ')} |`,
    ...rows.map(line),
  ].join('\n');
}

function limitText(criterion: AcceptanceCriterion): string {
  if (criterion.operator === null) return 'Not configured';
  if (criterion.operator === 'BETWEEN') {
    return `${criterion.limitMin} – ${criterion.limitMax}`;
  }
  return `${SYMBOLS[criterion.operator]} ${criterion.limitValue}`;
}

function boundsText(bounds: NumericBounds): string {
  const parts: string[] = [];
  if (bounds.gt !== undefined) parts.push(`> ${bounds.gt}`);
  if (bounds.gte !== undefined) parts.push(`≥ ${bounds.gte}`);
  if (bounds.lte !== undefined) parts.push(`≤ ${bounds.lte}`);
  return parts.join(', ');
}

function criteriaTable(criteria: AcceptanceCriterion[]): string {
  return table(
    [
      'Code',
      'Parameter',
      'Limit',
      'Unit',
      'Scope',
      'Class',
      'Mandatory',
      'Source document',
      'Pages',
      'Section',
      'Method',
      'Origin',
      'Approval',
      'Ambiguities',
    ],
    criteria.map((criterion) => [
      cell(criterion.code),
      cell(criterion.parameter.en),
      cell(limitText(criterion)),
      cell(criterion.unit),
      cell(criterion.scope),
      cell(criterion.criterionClass),
      criterion.mandatory ? 'Yes' : 'No',
      `${cell(criterion.sourceDocumentCode)} (${cell(criterion.sourceRevision)})`,
      cell(criterion.sourcePages),
      cell(criterion.sourceSection),
      `${cell(criterion.methodCode)} ${cell(criterion.methodVersion)}`,
      cell(criterion.origin),
      cell(criterion.approvalStatus),
      cell(criterion.ambiguityRefs.join(', ')),
    ]),
  );
}

/** Groups the parameters a module returns by their key, in order of first appearance. */
function groupParameters(
  parameters: readonly CalculatedParameter[],
): Map<string, CalculatedParameter[]> {
  const groups = new Map<string, CalculatedParameter[]>();
  for (const parameter of parameters) {
    const group = groups.get(parameter.parameterKey);
    if (group) group.push(parameter);
    else groups.set(parameter.parameterKey, [parameter]);
  }
  return groups;
}

function scopeText(values: readonly CalculatedParameter[]): string {
  const [first] = values;
  if (!first) return '—';
  if (first.scopeKey === null) return 'Test';
  const scope = first.scopeLabel?.en ?? first.scopeKey;
  if (values.length === 1) return `One value (${scope})`;
  // "1.0 mL/min · Reading 1" is one reading; "25 °C setpoint" is one setpoint.
  if (scope.includes('·')) return `Per reading (${values.length} values)`;
  return `Per setpoint or group (${values.length} values; first: ${scope})`;
}

function methodsDocument(): string {
  const lines: string[] = [
    '# Calibration methods',
    '',
    '> Generated by `npm run docs:generate` from the nine modules of the calculation',
    '> engine (`src/domain/calibration/engine/modules`),',
    '> `src/domain/calibration/testDefinitions.ts` and `src/domain/criteria/seed.ts`.',
    '> Do not edit this file by hand.',
    '',
    'The nine calibration tests defined by the authoritative reference are documented',
    'here exactly as the application implements them: the inputs the operator enters, the',
    'measurement structure of the raw-reading table, every value the engine calculates',
    'with its formula, the graphs, and the acceptance criteria seeded for the test.',
    '',
    '"Lamp Reference Energy" is intentionally absent: it is not one of the nine tests.',
    '',
    'Reading the tables:',
    '',
    '- **Formula** is the expression the engine evaluates, in decimal arithmetic. It is',
    '  the text stored with every calculated result, so a result can always be traced',
    '  back to the equation that produced it.',
    '- **Scope** tells whether a value belongs to the whole test, to a setpoint or to a',
    '  single reading. A criterion with scope `EACH_READING` is evaluated against every',
    '  value of its parameter; `EACH_SETPOINT` against every setpoint value;',
    '  `TEST_OVERALL` against the single test-level value.',
    '- **Acceptance limits are not part of a module.** They are listed with their source',
    '  document, page, method version and approval status. A limit that is not',
    '  `APPROVED` cannot support an official PASS decision.',
    `- **Engine version** ${ENGINE_VERSION}. Each test also carries its own formula version.`,
    '',
    '| Test | Name | Formula version | Source pages |',
    '| --- | --- | --- | --- |',
    ...HPLC_TEST_DEFINITIONS.map((test) => {
      const module = TEST_MODULES[test.code];
      return `| ${test.code} | ${cell(test.name.en)} | ${module.formulaVersion} | ${test.sourcePages} |`;
    }),
    '',
  ];

  for (const test of HPLC_TEST_DEFINITIONS) {
    const module: TestModule = TEST_MODULES[test.code];
    const criteria = CRITERIA_SEED.filter((criterion) => criterion.testCode === test.code);
    const calculation = module.calculate(validTestData(test.code), CRITERIA_SEED);
    const { input } = module;

    lines.push(
      `## ${test.code} — ${test.name.en}`,
      '',
      `**الاسم:** ${test.name.ar}`,
      '',
      `**Purpose:** ${test.purpose.en}`,
      '',
      `**الغرض:** ${test.purpose.ar}`,
      '',
      `**Measurement structure:** ${test.structure.en}`,
      '',
      `**بنية القياس:** ${test.structure.ar}`,
      '',
      `**Source pages:** ${test.sourcePages} · **Formula version:** ${module.formulaVersion}`,
      '',
      '### Inputs',
      '',
    );

    if (input.fields.length === 0) {
      lines.push('This test has no input outside the raw-reading table.', '');
    } else {
      lines.push(
        table(
          ['Key', 'Label', 'Type', 'Unit', 'Required', 'Bounds', 'Default', 'Notes'],
          input.fields.map((field) => [
            cell(field.key),
            cell(field.label.en),
            cell(field.type),
            cell(field.unit),
            field.required ? 'Yes' : 'No',
            cell(boundsText(field)),
            cell(field.defaultValue === undefined ? null : String(field.defaultValue)),
            cell(
              [
                field.mustBeTrue ? 'Must be ticked' : '',
                field.options
                  ? `Options: ${field.options.map((option) => option.value).join(', ')}`
                  : '',
                field.help?.en ?? '',
              ]
                .filter((note) => note.length > 0)
                .join(' · '),
            ),
          ]),
        ),
        '',
      );
    }

    lines.push(`### Raw-reading table — ${input.tableTitle.en}`, '');

    if (input.columns.length === 0) {
      lines.push('This test has no raw-reading table.', '');
    } else {
      lines.push(
        table(
          ['Column key', 'Label', 'Kind', 'Unit', 'Editable', 'Required', 'Bounds', 'Default'],
          input.columns.map((column) => [
            cell(column.key),
            cell(column.label.en),
            cell(column.kind),
            cell(column.unit),
            column.editable ? 'Yes' : 'No',
            column.required ? 'Yes' : 'No',
            cell(boundsText(column)),
            cell(column.defaultValue === undefined ? null : String(column.defaultValue)),
          ]),
        ),
        '',
        `**Rows:** ${input.rows.length}`,
        '',
      );

      const fixedKeys = [...new Set(input.rows.flatMap((row) => Object.keys(row.fixed)))];
      if (fixedKeys.length > 0) {
        lines.push('Fixed values of the rows (part of the measurement structure):', '');
        lines.push(
          table(
            ['Key', 'Values (number of rows)'],
            fixedKeys.map((key) => {
              const counts = new Map<string, number>();
              for (const row of input.rows) {
                const value = row.fixed[key];
                if (value === undefined) continue;
                const label =
                  typeof value === 'string' ? (row.display?.[key]?.en ?? value) : String(value);
                counts.set(label, (counts.get(label) ?? 0) + 1);
              }
              const entries = [...counts.entries()];
              const shown = entries
                .slice(0, 12)
                .map(([value, count]) => `${value} (${count})`)
                .join(', ');
              return [cell(key), cell(entries.length > 12 ? `${shown}, …` : shown)];
            }),
          ),
          '',
        );
      }

      if (input.calculatedColumns.length > 0) {
        lines.push(
          'Values shown next to the raw inputs while data are entered:',
          '',
          table(
            ['Key', 'Label', 'Unit'],
            input.calculatedColumns.map((column) => [
              cell(column.key),
              cell(column.label.en),
              cell(column.unit),
            ]),
          ),
          '',
        );
      }
      if (input.summaries.length > 0) {
        lines.push(
          'Summaries shown under the table, per row group:',
          '',
          table(
            ['Key', 'Label', 'Unit'],
            input.summaries.map((summary) => [
              cell(summary.key),
              cell(summary.label.en),
              cell(summary.unit),
            ]),
          ),
          '',
        );
      }
    }

    lines.push('### Calculated values', '');
    lines.push(
      table(
        ['Parameter key', 'Label', 'Unit', 'Formula', 'Category', 'Scope'],
        [...groupParameters(calculation.parameters)].map(([key, values]) => {
          const [first] = values;
          return [
            cell(key),
            cell(first?.label.en),
            cell(first?.unit),
            cell(first?.formula),
            cell(first?.category),
            cell(scopeText(values)),
          ];
        }),
      ),
      '',
    );

    lines.push('### Graphs', '');
    lines.push(
      table(
        ['Graph key', 'Title', 'X axis', 'Y axis', 'Series', 'Reference lines', 'Bands'],
        calculation.graphs.map((graph) => [
          cell(graph.graphKey),
          cell(graph.spec.title.en),
          cell(`${graph.spec.xAxis.label.en} (${graph.spec.xAxis.unit || 'no unit'})`),
          cell(`${graph.spec.yAxis.label.en} (${graph.spec.yAxis.unit || 'no unit'})`),
          cell(
            graph.spec.series
              .map(
                (series) => `${series.name.en} · ${series.type} · ${series.points.length} points`,
              )
              .join('; '),
          ),
          cell(
            graph.spec.referenceLines
              .map((line) => `${line.label.en} (${line.axis}, ${line.style})`)
              .join('; '),
          ),
          cell(graph.spec.bands.map((band) => band.label.en).join('; ')),
        ]),
      ),
      '',
    );
    lines.push(
      '### Acceptance criteria (seeded)',
      '',
      `Seeded criteria: ${criteria.length}. A criterion is identified by its code and`,
      'revision; the application stores a snapshot of the revision with every result.',
      '',
      criteriaTable(criteria),
      '',
    );
  }

  lines.push(
    '## Source quotations',
    '',
    'Verbatim text recorded with each seeded criterion. The authoritative PDF is a',
    'working template and not an approved SOP, so every criterion stays',
    '`PENDING_TECHNICAL_APPROVAL` until the laboratory approves a revision.',
    '',
  );
  for (const criterion of CRITERIA_SEED) {
    lines.push(
      `- **${criterion.code}** (${criterion.sourceDocumentCode}, ${criterion.sourcePages}${
        criterion.sourceSection ? `, ${criterion.sourceSection}` : ''
      }): "${criterion.sourceQuote.replace(/\s*\n\s*/g, ' ')}"`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

/** Built-in object types that are documented by name instead of field by field. */
const OPAQUE_TYPES = new Set([
  'ArrayBuffer',
  'Blob',
  'Date',
  'Decimal',
  'File',
  'Map',
  'Promise',
  'Set',
  'Uint8Array',
]);

/**
 * Text of a type. Named unions keep their name (their values are listed with the
 * field); an object type is spelled out with its fields, one or two levels deep.
 */
function typeText(checker: ts.TypeChecker, type: ts.Type, depth = 0): string {
  if (type.isUnion()) {
    const alias = type.aliasSymbol?.getName();
    if (alias && alias !== '__type') return alias;
    return type.types.map((member) => typeText(checker, member, depth)).join(' | ');
  }
  if (checker.isArrayType(type)) {
    const [element] = checker.getTypeArguments(type as ts.TypeReference);
    return `${element ? typeText(checker, element, depth + 1) : 'unknown'}[]`;
  }
  if (type.flags & ts.TypeFlags.Object) {
    const name = type.aliasSymbol?.getName() ?? type.symbol.getName();
    if (depth >= 2 || OPAQUE_TYPES.has(name)) return name || 'object';
    const properties = checker.getPropertiesOfType(type);
    if (properties.length === 0 || properties.length > 16) return name || 'object';
    const fields = properties.map((property) => {
      const declaration = property.valueDeclaration ?? property.declarations?.[0];
      const propertyType = declaration
        ? checker.getTypeOfSymbolAtLocation(property, declaration)
        : checker.getDeclaredTypeOfSymbol(property);
      const optional = property.flags & ts.SymbolFlags.Optional ? '?' : '';
      return `${property.getName()}${optional}: ${typeText(checker, propertyType, depth + 1)}`;
    });
    return `{ ${fields.join('; ')} }`;
  }
  return checker.typeToString(type);
}

/** The members of a named union in the order of the constant that declares them. */
function unionValues(
  checker: ts.TypeChecker,
  type: ts.UnionType,
  declaration: ts.TypeAliasDeclaration,
): string[] {
  const members = type.types.map((member) => checker.typeToString(member));
  const { type: typeNode } = declaration;
  if (!ts.isIndexedAccessTypeNode(typeNode)) return members;
  // `(typeof SESSION_STATUSES)[number]` — the query may be wrapped in parentheses.
  let objectType: ts.TypeNode = typeNode.objectType;
  while (ts.isParenthesizedTypeNode(objectType)) objectType = objectType.type;
  if (!ts.isTypeQueryNode(objectType)) return members;
  const constantName = objectType.exprName.getText();
  for (const statement of declaration.getSourceFile().statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const variable of statement.declarationList.declarations) {
      // `[...] as const` is an AsExpression around the array literal.
      const expression = variable.initializer;
      const initializer =
        expression && ts.isAsExpression(expression) ? expression.expression : expression;
      if (
        variable.name.getText() !== constantName ||
        !initializer ||
        !ts.isArrayLiteralExpression(initializer)
      ) {
        continue;
      }
      const ordered = initializer.elements.map((element) =>
        checker.typeToString(checker.getTypeAtLocation(element)),
      );
      const sameMembers =
        ordered.length === members.length && ordered.every((value) => members.includes(value));
      return sameMembers ? ordered : members;
    }
  }
  return members;
}

/**
 * A field whose declared type is the name of a union (`SessionStatus`), with the
 * values of that union in declaration order.
 */
function namedUnion(
  checker: ts.TypeChecker,
  declaration: ts.Declaration,
): { name: string; values: string[] } | null {
  if (!ts.isPropertySignature(declaration) || !declaration.type) return null;
  const { type: typeNode } = declaration;
  if (!ts.isTypeReferenceNode(typeNode)) return null;
  const symbol = checker.getSymbolAtLocation(typeNode.typeName);
  const alias = symbol?.declarations?.find(ts.isTypeAliasDeclaration);
  if (!alias) return null;
  const aliasType = checker.getTypeAtLocation(alias.type);
  if (!aliasType.isUnion()) return null;
  return {
    name: typeNode.typeName.getText(),
    values: unionValues(checker, aliasType, alias),
  };
}

/** One line of documentation for a property symbol. */
function propertyRow(checker: ts.TypeChecker, symbol: ts.Symbol): string[] {
  const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
  if (!declaration) return [cell(symbol.getName()), '—', '—', '—'];
  const type = checker.getTypeOfSymbolAtLocation(symbol, declaration);
  const optional = (symbol.flags & ts.SymbolFlags.Optional) !== 0;
  const nullable =
    type.isUnion() &&
    type.types.some(
      (member) => (member.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined)) !== 0,
    );
  const parts: string[] = [];
  const documentation = ts.displayPartsToString(symbol.getDocumentationComment(checker));
  if (documentation.length > 0) parts.push(documentation.replace(/\s*\n\s*/g, ' '));
  const named = namedUnion(checker, declaration);
  if (named) {
    const values = named.values.map((value) => `\`${value.replace(/"/g, '')}\``);
    parts.push(`Values: ${values.join(', ')}.`);
  }
  return [
    cell(symbol.getName()),
    `\`${cell(named ? named.name : typeText(checker, type))}\``,
    optional || nullable ? 'No' : 'Yes',
    cell(parts.join(' ')),
  ];
}

function schemaDocument(): string {
  const schemaPath = path.join(projectRoot, 'src/core/db/schema.ts');
  // The compiler options of the project are needed for the `@/` path alias.
  const configFile = ts.readConfigFile(path.join(projectRoot, 'tsconfig.json'), ts.sys.readFile);
  if (configFile.error) {
    throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'));
  }
  const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, projectRoot);
  const program = ts.createProgram({ rootNames: [schemaPath], options: parsed.options });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(schemaPath);
  if (!source) throw new Error('The schema source file was not loaded');

  const tablesDeclaration = source.statements.find(
    (statement): statement is ts.InterfaceDeclaration =>
      ts.isInterfaceDeclaration(statement) && statement.name.text === 'DatabaseTables',
  );
  if (!tablesDeclaration) throw new Error('DatabaseTables was not found');
  const tablesType = checker.getTypeAtLocation(tablesDeclaration);

  const lines: string[] = [
    '# Database schema',
    '',
    '> Generated by `npm run docs:generate` from `src/core/db/schema.ts` and the',
    '> TypeScript types of the stored records. Do not edit this file by hand.',
    '',
    `The application stores every record in the IndexedDB database \`${DB_NAME}\`,`,
    `schema version ${DB_SCHEMA_VERSION}, through Dexie. The database has`,
    `${Object.keys(SCHEMA_V1).length} stores. The seed version is ${SEED_VERSION}.`,
    '',
    'Dexie index syntax: the first entry is the primary key, `&` marks a unique index',
    'and `[a+b]` a compound index. Only fields that are searched or sorted on are',
    'indexed; the complete record, including every raw measurement, is stored as the',
    'value. A field marked as not required may be `null` or absent in older records.',
    '',
    'How the stores are used — transactions, live queries, upgrades, quota — is',
    'described in [indexeddb.md](indexeddb.md).',
    '',
    '## Stores',
    '',
    '| Store | Record | Primary key | Indexes |',
    '| --- | --- | --- | --- |',
  ];

  const storeDetails: string[][] = [];
  for (const store of tablesType.getProperties()) {
    const name = store.getName() as keyof DatabaseTables;
    const tableType = checker.getTypeOfSymbolAtLocation(store, tablesDeclaration);
    const [entityType, keyType] = checker.getTypeArguments(tableType as ts.TypeReference);
    const entityName = entityType?.aliasSymbol?.getName() ?? entityType?.symbol.getName() ?? '?';
    const indexes = (SCHEMA_V1[name] as string)
      .split(',')
      .slice(1)
      .map((index) => index.trim());
    lines.push(
      `| \`${name}\` | \`${entityName}\` | \`${checker.typeToString(keyType as ts.Type)}\` | ${
        indexes.length > 0 ? indexes.map((index) => `\`${index}\``).join(', ') : '—'
      } |`,
    );

    const entitySymbol = entityType?.aliasSymbol ?? entityType?.symbol;
    const description = entitySymbol
      ? ts.displayPartsToString(entitySymbol.getDocumentationComment(checker))
      : '';
    const properties = entityType ? checker.getPropertiesOfType(entityType) : [];
    storeDetails.push([
      `### \`${name}\` — ${entityName}`,
      '',
      description.replace(/\s*\n\s*/g, ' '),
      '',
      table(
        ['Field', 'Type', 'Required', 'Description'],
        properties.map((property) => propertyRow(checker, property)),
      ),
      '',
    ]);
  }

  lines.push('', ...storeDetails.flat());
  return lines.join('\n');
}

function ambiguityRegister(): string {
  const open = AMBIGUITY_REGISTER.filter((entry) => entry.status === 'OPEN').length;
  const lines: string[] = [
    '# Requirements and ambiguity register',
    '',
    '> Generated by `npm run docs:generate` from `src/domain/criteria/ambiguityRegister.ts`.',
    '> Do not edit this file by hand.',
    '',
    '## Status of the authoritative reference',
    '',
    '| Document | Code | Status | File attached |',
    '| --- | --- | --- | --- |',
    '| HPLC Calibration – Nine Tests – Instructions, Equations, Data-Entry Forms & Graph Templates | `HPLC-9-TESTS-EN-REVISED` | WORKING_TEMPLATE | Supplied and verified; attach it locally |',
    '| Master engineering prompt (first transcription) | `MASTER-ENGINEERING-PROMPT` | DRAFT | Not distributed |',
    '',
    'The 32-page PDF was supplied by the laboratory on 2026-12-04 and inspected. Every',
    'seeded quotation and page reference was verified verbatim against it. The file is not',
    'distributed with the application: attach it to the document record (Acceptance criteria',
    '→ Source documents) so that reviewers can open the cited pages. The document states',
    'that it is a working template and not an approved SOP, so every seeded criterion',
    'remains `PENDING_TECHNICAL_APPROVAL` and cannot produce an official PASS. The',
    'application never invents a limit or a reading.',
    '',
    '## Open decisions',
    '',
    `${open} of ${AMBIGUITY_REGISTER.length} entries are open. Each entry states the current`,
    'behaviour of the application and the laboratory decision that is required. None of',
    'them may be closed by the software: a decision is closed only by an approved',
    'criterion revision created by the laboratory.',
    '',
  ];

  for (const entry of AMBIGUITY_REGISTER) {
    lines.push(
      `### ${entry.id} — ${entry.title.en}`,
      '',
      `**العنوان:** ${entry.title.ar}`,
      '',
      `- **Tests:** ${entry.tests.join(', ')}`,
      `- **Status:** ${entry.status}`,
      `- **Current behaviour:** ${entry.summary.en}`,
      `- **السلوك الحالي:** ${entry.summary.ar}`,
      `- **Decision required:** ${entry.decisionRequired.en}`,
      `- **القرار المطلوب:** ${entry.decisionRequired.ar}`,
      '',
    );
  }
  return lines.join('\n');
}

fs.mkdirSync(docsDirectory, { recursive: true });
fs.writeFileSync(path.join(docsDirectory, 'calibration-methods.md'), methodsDocument(), 'utf8');
fs.writeFileSync(path.join(docsDirectory, 'database-schema.md'), schemaDocument(), 'utf8');
fs.writeFileSync(
  path.join(docsDirectory, 'requirements-and-ambiguity-register.md'),
  ambiguityRegister(),
  'utf8',
);

process.stdout.write(
  `Generated docs/calibration-methods.md, docs/database-schema.md and docs/requirements-and-ambiguity-register.md (${HPLC_TEST_DEFINITIONS.length} tests, ${CRITERIA_SEED.length} criteria, ${Object.keys(SCHEMA_V1).length} stores, ${AMBIGUITY_REGISTER.length} ambiguities)\n`,
);
