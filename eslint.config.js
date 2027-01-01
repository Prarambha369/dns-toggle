// GNOME Shell's own lint setup (gnome-shell tools/eslint.config.js), trimmed for an extension.
import {defineConfig} from '@eslint/config-helpers';
import globals from 'globals';
import gnome from 'eslint-config-gnome';

export default defineConfig([
    gnome.configs.recommended,
    gnome.configs.jsdoc,
    {
        ignores: ['node_modules', 'dist'],
    }, {
        languageOptions: {globals: {global: 'readonly'}},
    }, {
        rules: {
            camelcase: ['error', {properties: 'never'}],
            'consistent-return': 'error',
            'eqeqeq': ['error', 'smart'],
            'prefer-arrow-callback': 'error',
            'prefer-const': ['error', {destructuring: 'all'}],
            'jsdoc/require-param-description': 'off',
            'jsdoc/require-jsdoc': 'off',
        },
    }, {
        files: ['tests/**', 'eslint.config.js'],
        languageOptions: {globals: globals.node},
    },
]);
