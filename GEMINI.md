# Workspace Rules — dmst-chot-keo (Chốt Kèo)

## Graphify-First Workflow (Mandatory Before Any Code Edit or Investigation)

Whenever you need to inspect, understand, debug, refactor, or edit code in this repository, **ALWAYS use the Graphify knowledge graph in `graphify-out/` first** before opening or grepping raw source files:

1. **Orient via the Graph First**:
   - Read `graphify-out/GRAPH_REPORT.md` to understand project communities, god nodes, and cross-module bridges.
   - Query `graphify-out/graph.json` via the Graphify CLI before making any edit plan:
     - `graphify query "<question>"` (broad BFS context; add `--dfs` to trace a specific path)
     - `graphify path "<NodeA>" "<NodeB>"` (shortest dependency/call path between two symbols or modules)
     - `graphify explain "<Node>"` (focused neighborhood and relationships of a specific symbol)
2. **Targeted File Reads Only After Graph Lookup**:
   - Use Graphify results (exact `source_file` and `source_location`) to identify the minimal set of files and blast radius impacted by your edit.
   - Only read full source files once Graphify has narrowed down the relevant nodes/files.
3. **Keep the Graph Updated After Edits**:
   - If `graphify-out/graph.json` is missing (e.g., on a fresh clone), rebuild it with `/graphify .`.
   - After modifying source files, adding new modules, or refactoring, run `/graphify . --update` (incremental update) so the graph stays accurate for subsequent tasks.
4. **Never Commit `graphify-out/`**:
   - `graphify-out/` is a local developer/agent artifact listed in `.gitignore`. Never force-add or push `graphify-out/` to GitHub.
