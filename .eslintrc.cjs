module.exports = {
	root: true,
	extends: ['eslint:recommended', 'prettier'],
	overrides: [{ files: ['*.svelte'], extends: ['plugin:svelte/base'] }],
	parserOptions: {
		sourceType: 'module',
		ecmaVersion: 2022
	},
	env: {
		browser: true,
		es2022: true,
		node: true
	}
};
