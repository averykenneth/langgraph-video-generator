#!/usr/bin/env tsx
import "../src/pipeline/env.js";
import { buildGenerateGraph } from "../src/pipeline/agent/graph.js";

const graph = buildGenerateGraph();
const drawable = await graph.getGraphAsync();
console.log(drawable.drawMermaid());
