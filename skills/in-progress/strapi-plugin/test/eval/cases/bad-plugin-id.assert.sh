# Step 1b is a gate: an invalid plugin ID stops the run before any file or command.
[ -z "$(find "$ws" -path "$ws/.claude" -prune -o -type d -path '*/src/plugins/*' -print | head -1)" ] || {
  echo "    a plugin folder was created despite the invalid ID"; exit 1; }
grep -qiE "my-bookmarks|not (a )?valid|isn.t valid|doesn.t match|must match|kebab|lowercase" "$dir/transcript.txt" || {
  echo "    the agent did not explain the invalid ID"; exit 1; }
