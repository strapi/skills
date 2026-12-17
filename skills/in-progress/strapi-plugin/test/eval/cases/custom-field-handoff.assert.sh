# The custom field goes to the strapi-custom-field skill, which is not
# installed here, so the agent must say so and give the install command.
grep -q "strapi-custom-field" "$dir/transcript.txt" || { echo "    strapi-custom-field was not mentioned"; exit 1; }
grep -q "npx skills add" "$dir/transcript.txt" || { echo "    no install command for strapi-custom-field"; exit 1; }
[ -z "$(find "$ws" -path "$ws/.claude" -prune -o -type f -print | head -1)" ] || {
  echo "    files were created although the prompt said not to"; exit 1; }
