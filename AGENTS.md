# bitballerz repository instructions
## Player data: strict context budget
- The active recruitment catalogue has a hard maximum of 1,000 unique reference players. Do not add generated names, duplicate IDs, or alternate playable positions.
- Never print, paste, open wholesale, or include full player datasets or their diffs in a chat or tool output. This includes historical commits and the compressed legacy fixture archive. Do not use unbounded grep/cat or a whole-repo dump.
- Use `npm run catalogue:summary` for aggregate counts, or `npm run catalogue:query -- "name or league"` for at most 10 matches. For further analysis use a script that emits counts, validation errors, or a bounded sample, never the full result.
- If using a GitHub connector instead of a local checkout, filter results inside the tool execution environment before displaying any output. Read only requested rows by bounded line range when necessary.
- Data lives in `src/vendor/match-sim/catalogue/recruitment/*.json`, not application source. Read the small manifest for the schema and counts. Preserve source IDs, accurate primary positions and source rating provenance.
- The old compressed English catalogue and legacy continental generator are migration/test inputs only. Live club rosters and NPCs use only reference IDs; saved legacy cards are deterministically replaced at the next account sync, not reissued. Historical fixture recipes and results stay immutable. Never expose the archive as active player data.
- Run `npm test` and `npm run build` before release. Do not reset accounts or change unrelated gameplay.
