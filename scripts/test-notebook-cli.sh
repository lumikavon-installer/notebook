#!/bin/sh
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
test_dir=$(mktemp -d)
trap '/bin/rm -rf "$test_dir"' EXIT HUP INT TERM
mkdir -p "$test_dir/local/bin" "$test_dir/bin"
cp "$root/src-tauri/cli/notebook-cli" "$test_dir/local/bin/notebook-cli"
cat > "$test_dir/bin/notebook" <<'EOF'
#!/bin/sh
printf 'launched\n' > "$NOTEBOOK_TEST_MARKER"
EOF
chmod +x "$test_dir/bin/notebook"
export NOTEBOOK_TEST_MARKER="$test_dir/launched"
export PATH="$test_dir/bin"

/bin/sh "$test_dir/local/bin/notebook-cli" --help | /usr/bin/grep -q 'Usage: notebook-cli'
/bin/sh "$test_dir/local/bin/notebook-cli" --version | /usr/bin/grep -qx 'notebook-cli 0.1.0'
if /bin/sh "$test_dir/local/bin/notebook-cli" invalid 2>/dev/null; then exit 1; fi
if /bin/sh "$test_dir/local/bin/notebook-cli" show extra 2>/dev/null; then exit 1; fi
/bin/sh "$test_dir/local/bin/notebook-cli" show
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  test ! -f "$NOTEBOOK_TEST_MARKER" || break
  /bin/sleep 0.1
done
test -f "$NOTEBOOK_TEST_MARKER"
/bin/rm "$NOTEBOOK_TEST_MARKER" "$test_dir/bin/notebook"
if /bin/sh "$test_dir/local/bin/notebook-cli" show 2>/dev/null; then exit 1; fi
printf 'notebook-cli tests passed\n'
