import tseslint from "typescript-eslint";
/* Solo reglas que detectan errores reales. El estilo denso del código es deliberado y no se reformatea. */
export default tseslint.config(
  { ignores: [".next/", "dist/", "node_modules/", "next-env.d.ts", "auditoria/"] },
  { files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts", "pruebas/**/*.ts"], extends: [tseslint.configs.base], languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error", "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: false }], "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/no-explicit-any": "error", "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "@typescript-eslint/switch-exhaustiveness-check": "error", "@typescript-eslint/only-throw-error": "error",
      "no-eval": "error", "no-implied-eval": "error", "no-new-func": "error", "no-debugger": "error", "no-constant-condition": ["error", { checkLoops: false }], eqeqeq: ["error", "always", { null: "ignore" }], "no-control-regex": "off",
      "no-restricted-syntax": ["error",
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: "Inserta HTML sin escapar." },
        { selector: "CallExpression[callee.object.name='console'][callee.property.name=/log|debug|info/]", message: "Usa registrar(): sanea los datos y agrega la correlación." }],
    } },
  { files: ["src/comandos/**", "scripts/**"], rules: { "no-restricted-syntax": "off" } },
  { files: ["pruebas/**"], rules: { "@typescript-eslint/no-explicit-any": "off" } },
);
