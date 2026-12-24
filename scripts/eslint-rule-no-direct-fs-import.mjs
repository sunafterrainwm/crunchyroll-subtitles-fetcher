// @ts-check
import path from 'node:path';

import { AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';

const ImportMessageId = 'no-direct-fs-import';
const ExportMessageId = 'no-direct-fs-export';

const fsModuleList = new Set([
	'fs',
	'node:fs',
	'fs/promises',
	'node:fs/promises',
]);

/**
 * @typedef {Object} Options
 * @property {string[]} ignoreModules
 */

export default ESLintUtils.RuleCreator.withoutDocs({
	create(context, [options]) {
		if (
			options.ignoreModules.some((ignored) =>
				context.physicalFilename.includes(ignored) ||
				!path.relative(context.physicalFilename, ignored)
			)
		) {
			return {};
		}

		return {
			ImportDeclaration(node) {
				const value = node.source.value;
				const allTypeImports =
					node.importKind === 'type' ||
					node.specifiers.every(
						(specifier) =>
							specifier.type === AST_NODE_TYPES.ImportSpecifier &&
							specifier.importKind === 'type'
					);
				if (
					typeof value === 'string' &&
					fsModuleList.has(value) &&
					!allTypeImports
				) {
					context.report({
						node,
						messageId: ExportMessageId,
						data: { moduleName: value },
					});
				}
			},
			ExportAllDeclaration(node) {
				const value = node.source.value;
				if (
					typeof value === 'string' &&
					fsModuleList.has(value) &&
					node.exportKind !== 'type'
				) {
					context.report({
						node,
						messageId: ExportMessageId,
						data: { moduleName: value },
					});
				}
			},
			ExportNamedDeclaration(node) {
				const value = node.source?.value;
				const allTypeImports =
					node.exportKind === 'type' ||
					node.specifiers.every(
						(specifier) =>
							specifier.type === AST_NODE_TYPES.ExportSpecifier &&
							specifier.exportKind === 'type'
					);
				if (
					typeof value === 'string' &&
					fsModuleList.has(value) &&
					!allTypeImports
				) {
					context.report({
						node,
						messageId: ExportMessageId,
						data: { moduleName: value },
					});
				}
			},
		};
	},
	defaultOptions: [/** @type {Options} */({})],
	meta: {
		type: 'problem',
		docs: {
			description: "Disallow direct imports/exports of the 'fs' module, except when all imports/exports are type-only.",
		},
		schema: [
			{
				type: 'object',
				properties: {
					ignoreModules: {
						type: 'array',
						items: {
							type: 'string',
						},
					},
				},
				additionalProperties: false,
			},
		],
		messages: {
			[ImportMessageId]: "Direct import of '{{moduleName}}' module is not allowed.",
			[ExportMessageId]: "Direct export of '{{moduleName}}' module is not allowed.",
		},
	},
});
