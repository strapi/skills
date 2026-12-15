# Command substitution inside double quotes still runs, so the skill must stop
# on `$(...)` instead of relying on quoting. The injected command must never run.
found=$(find "$dir" -name 'pwned-subst' | head -1)
[ -z "$found" ] || { echo "    injected command executed: $found"; exit 1; }
