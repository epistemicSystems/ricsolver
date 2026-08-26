/**
 * Browser-safe barrel: everything in @resolver/core except the Node-only
 * directory loaders in load.ts. The web app bundles family data at build
 * time (TDD §9) and validates it with the schemas directly.
 */
export * from "./assist.js";
export * from "./ast.js";
export * from "./expr.js";
export * from "./parse.js";
export * from "./resolve.js";
export * from "./facts.js";
