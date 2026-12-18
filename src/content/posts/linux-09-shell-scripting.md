---
title: "Shell scripting: save your commands and make them safe"
date: 2026-11-24
category: "Linux Course"
tags: ["linux", "course", "scripting", "bash"]
excerpt: "Variables, decisions, loops, functions, and the habits that make a script fail safely. You write a log report, a backup script, and schedule them."
series: "Linux from zero to your own tiny OS"
part: 9
draft: false
---
In Part 8 you built a pipeline that answers one question about a log. Tomorrow you will want the same answer again, for a different file, at 3 a.m., with nobody typing. A **script** is the answer: a text file of commands that the shell runs for you. This part teaches the small language around those commands, and, more important, how to write scripts that do not wreck your machine when something goes wrong.

## The problem

Typing the same ten commands every day is slow and error-prone. You want to save them, run them with different inputs, make decisions ("if the log has errors, warn me"), repeat things ("for every file in this folder"), and schedule them. All of that is what the shell already offers. You have used the shell as a prompt. Now you use it as a programming language.

## Your first script

Create a file called `hello.sh`:

```bash
#!/bin/bash
echo "Hello from a script"
```

Run it:

```text
$ ./hello.sh
bash: ./hello.sh: Permission denied
$ chmod +x hello.sh
$ ./hello.sh
Hello from a script
```

The first attempt fails for a reason you learned in Part 6: a new file has no `x` (execute) permission. `chmod +x` adds it. Now look at the first line, `#!/bin/bash`, called the **shebang**. Look at its bytes:

```text
$ file hello.sh
hello.sh: Bourne-Again shell script, ASCII text executable
$ head -c 2 hello.sh | xxd
00000000: 2321                                     #!
```

`23 21` is `#!` in ASCII (Part 1). Here is what happens when you type `./hello.sh`. Your shell does `fork` and `exec` (Part 7). The kernel looks at the first bytes of the file. If they are `7f 45 4c 46` (the letters ELF), it is a compiled program, like the ones you built in Part 3. If they are `#!`, the kernel reads the rest of the line, and runs **that program** with the script as its argument. So `./hello.sh` really becomes `/bin/bash ./hello.sh`. In the Linux source, this is `fs/binfmt_script.c`, next to `fs/binfmt_elf.c` for programs.

So a script is not magic. Here is the proof. A shell is a program that reads commands from its stdin (Part 8). Normally stdin is your keyboard. Point it at the file instead:

```text
$ bash < hello.sh
Hello from a script
$ printf 'echo first\necho second\nls /etc/hostname\nexit\n' > cmds.txt
$ ./mini-shell2 < cmds.txt
mini$ first
mini$ second
mini$ /etc/hostname
mini$
```

Your own `mini-shell2` from Part 8 just ran a "script". **A script is a shell reading its commands from a file instead of a keyboard.**

## Variables

```bash
#!/bin/bash
name="Alice"
today=$(date +%F)
count=$((2 + 3))
echo "Hello, $name. Today is $today. 2 + 3 = $count"
echo "script: $0, first arg: $1, number of args: $#"
```

```text
$ chmod +x vars.sh
$ ./vars.sh apple pear
Hello, Alice. Today is 2026-12-11. 2 + 3 = 5
script: ./vars.sh, first arg: apple, number of args: 2
```

What is new here:

| Syntax | Meaning |
|---|---|
| `name="Alice"` | Store a value. **No spaces** around the `=` |
| `$name` or `${name}` | Read it back |
| `$(command)` | Run the command and use its output as text. Called command substitution |
| `$((2 + 3))` | Do integer arithmetic |
| `$0`, `$1`, `$2` | The script's name and its arguments |
| `$#`, `$@` | The number of arguments, and all of them |
| `$?` | The exit code of the last command (Part 3). 0 means success |

Variables set in a script are private to it. To pass one to the programs the script starts, use `export name`. Those are **environment variables**. Every process has them, and `exec` keeps them (Part 7). Look at yours with `env`. `HOME`, `USER` and `PATH` are the famous ones.

### The quote rule

From Part 5: the shell rewrites your line before running it. A variable is replaced by its value, and then the result is split into words at spaces. This bites:

```text
$ touch "my file.txt"
$ f="my file.txt"
$ ls $f
ls: cannot access 'my': No such file or directory
ls: cannot access 'file.txt': No such file or directory
$ ls "$f"
my file.txt
```

Without quotes, `$f` became two words, so `ls` got two arguments. **Always write `"$variable"` in double quotes**, unless you have a reason not to. If you remember one rule from this part, make it this one.

## Decisions

```bash
#!/bin/bash
for path in "$@"; do
    if [ -d "$path" ]; then
        echo "$path is a directory"
    elif [ -f "$path" ]; then
        echo "$path is a file with $(wc -c < "$path") bytes"
    else
        echo "$path does not exist"
    fi
done
```

```text
$ ./check.sh /etc hello.sh nothing.txt
/etc is a directory
hello.sh is a file with 39 bytes
nothing.txt does not exist
```

The shape is `if CONDITION; then ... elif ...; else ...; fi`. The condition is **a command**, and the shell looks at its exit code: 0 means true, anything else means false. The thing in square brackets is a command too. It is called `test`:

```text
$ type [
[ is a shell builtin
```

That is why you need spaces inside the brackets: `[ -d "$path" ]` is the command `[` with the arguments `-d`, the path, and `]`. The tests you will use most:

| Test | True when |
|---|---|
| `-e path` | the path exists |
| `-f path`, `-d path` | it is a regular file, it is a folder |
| `-r path`, `-w path`, `-x path` | you may read, write, run it (Part 6) |
| `-s path` | the file is not empty |
| `-z "$s"`, `-n "$s"` | the text is empty, it is not empty |
| `"$a" = "$b"`, `!=` | the texts are equal, they differ |
| `$a -eq $b`, `-ne`, `-lt`, `-le`, `-gt`, `-ge` | the numbers are equal, differ, less, at most, greater, at least |

You can chain commands by their exit code. `a && b` runs `b` only if `a` succeeded. `a || b` runs `b` only if `a` failed. `a ; b` runs both. For example: `[ -f "$log" ] || { echo "no log" >&2; exit 2; }`.

## Loops

```text
$ for i in 1 2 3; do echo "round $i"; done
round 1
round 2
round 3
$ for f in *.sh; do echo "script: $f"; done
script: backup.sh
script: check.sh
script: hello.sh
$ printf 'one\ntwo\n' > words.txt
$ while read -r line; do echo "got: $line"; done < words.txt
got: one
got: two
```

`for` walks over a list of words. In the second example, `*.sh` is a wildcard that the shell expands first (Part 5). `while read -r line` reads one line at a time from stdin, which we point at a file with `<` (Part 8). There is also `case`, for matching one value against several patterns:

```text
$ case "png" in jpg|png) echo "an image";; *) echo "other";; esac
an image
```

## Functions

```text
$ greet() { local who=${1:-world}; echo "hi $who"; }
$ greet
hi world
$ greet Bob
hi Bob
```

A function is a named group of commands. Its arguments are `$1`, `$2`. `local` keeps a variable inside the function. `${1:-world}` means "the first argument, or `world` if there is none". A related form, `${1:?message}`, stops with the message if the argument is missing. You will see it in the backup script.

## Write scripts that fail safely

A script runs without you watching. So it must stop when something goes wrong, and never carry on blindly. Three lines at the top make that the default:

```bash
set -euo pipefail
```

| Option | What it does |
|---|---|
| `-e` | Stop the script as soon as a command fails |
| `-u` | Treat an unset variable as an error |
| `-o pipefail` | A pipeline fails if **any** stage fails, not only the last |

Why they matter. First, `-u`. Imagine a cleanup script with the line `rm -rf "$TARGET_DIR"/old`. If `TARGET_DIR` is accidentally empty, that becomes `rm -rf /old`, and with a typo in the wrong place, something much worse. Try the safe version:

```bash
#!/bin/bash
set -u
echo "Deleting $TARGET_DIR/old"
```

```text
$ ./unsafe.sh
./unsafe.sh: line 3: TARGET_DIR: unbound variable
```

The script stopped before doing anything. Second, `-e`:

```text
$ bash -c 'set -e; false; echo "never printed"'
$ echo $?
1
```

`false` is a command that always fails, so the script stopped there. Third, `pipefail`:

```text
$ bash -c 'false | true; echo "status: $?"'
status: 0
$ bash -c 'set -o pipefail; false | true; echo "status: $?"'
status: 1
```

Without `pipefail` the pipeline reports only the last command, `true`, so a failure in the middle is invisible.

There is one gotcha you should know now, so it does not surprise you later. Remember Part 8: when the reader of a pipe finishes early, the writer is killed by the signal **SIGPIPE** (Part 7). That is normal. But with `pipefail`, it counts as a failure:

```text
$ bash -c 'seq 1 1000000 | head -n 1; echo "status: $?"'
1
status: 0
$ bash -c 'set -eo pipefail; seq 1 1000000 | head -n 1; echo "not reached"'
1
$ echo $?
141
```

`head -n 1` quit after one line, `seq` was killed by SIGPIPE (signal 13, so the exit code is 128 + 13 = 141), and `-e` ended the script. If a script reads a lot of data through `head`, handle this case, for example by ending the pipeline with `|| true`.

### Clean up after yourself

`trap` runs a command when the script exits, however it exits:

```bash
#!/bin/bash
tmp=$(mktemp)
trap 'rm -f "$tmp"; echo cleaned' EXIT
echo "working with $tmp"
```

```text
$ ./trapdemo.sh
working with /tmp/tmp.k3FzQ1xPaB
cleaned
```

`mktemp` creates a temporary file with a random name, so two runs never collide. The `trap` makes sure it is deleted even if the script is stopped.

### Habits of a safe script

- Put `set -euo pipefail` at the top.
- Quote every variable: `"$var"`.
- Check the arguments before doing anything. Print usage messages to **stderr** (`>&2`, Part 8).
- Use meaningful exit codes: 0 for success, 1 for "the check found a problem", 2 for "you called me wrongly".
- Print what you do, so a log tells the story later.

## A real script: the log report

Put Part 8 to work. This script takes a log file and prints a summary. It exits with 1 if the log contains server errors, so that another program (cron, a monitor) can notice.

```bash
#!/bin/bash
# logreport.sh - summarise a web server access log
set -euo pipefail

usage() { echo "usage: $0 LOGFILE" >&2; exit 2; }
[ $# -eq 1 ] || usage
log=$1
[ -r "$log" ] || { echo "cannot read $log" >&2; exit 2; }

echo "Requests:  $(wc -l < "$log")"
echo "Top visitors:"
awk '{print $1}' "$log" | sort | uniq -c | sort -rn | head -n 3 | awk '{printf "  %s requests from %s\n", $1, $2}'
echo "Status codes:"
awk '{print $9}' "$log" | sort | uniq -c | awk '{printf "  %s: %s\n", $2, $1}'

errors=$(awk '$9 >= 500' "$log" | wc -l)
if [ "$errors" -gt 0 ]; then
    echo "WARNING: $errors server errors (5xx)" >&2
    exit 1
fi
echo "No server errors."
```

Run it on the `access.log` from Part 8, and check the exit codes:

```text
$ chmod +x logreport.sh
$ ./logreport.sh access.log
Requests:  12
Top visitors:
  4 requests from 203.0.113.5
  3 requests from 198.51.100.7
  3 requests from 192.0.2.44
Status codes:
  200: 6
  302: 1
  304: 1
  404: 2
  500: 2
WARNING: 2 server errors (5xx)
$ echo $?
1
$ ./logreport.sh
usage: ./logreport.sh LOGFILE
$ echo $?
2
$ ./logreport.sh nothing.log
cannot read nothing.log
$ echo $?
2
```

Read the script like a professional. The first lines check the arguments. `usage` prints to stderr and exits with 2. The three pipelines are exactly the ones you built in Part 8, now with the log name in a variable and **quoted**. The last block decides the exit code. (The `head -n 3` after `pipefail` is safe here because the data is tiny. On a huge log it can trigger the SIGPIPE gotcha above.)

## Another real script: backups

```bash
#!/bin/bash
set -euo pipefail
src=${1:?usage: backup.sh SRC_DIR DEST_DIR}
dest=${2:?usage: backup.sh SRC_DIR DEST_DIR}

mkdir -p "$dest"
stamp=$(date +%Y%m%d-%H%M%S)
archive="$dest/backup-$stamp.tar.gz"
tar -czf "$archive" -C "$(dirname "$src")" "$(basename "$src")"
echo "created $archive"

# keep only the 3 newest backups
ls -1t "$dest"/backup-*.tar.gz | tail -n +4 | xargs -r rm --
```

```text
$ mkdir data && echo important > data/a.txt
$ for i in 1 2 3 4 5; do ./backup.sh data bk; sleep 1; done
created bk/backup-20261210-003332.tar.gz
created bk/backup-20261210-003333.tar.gz
created bk/backup-20261210-003334.tar.gz
created bk/backup-20261210-003335.tar.gz
created bk/backup-20261210-003336.tar.gz
$ ls bk
backup-20261210-003334.tar.gz
backup-20261210-003335.tar.gz
backup-20261210-003336.tar.gz
$ ./backup.sh
./backup.sh: line 3: 1: usage: backup.sh SRC_DIR DEST_DIR
```

Five backups were made, and only the three newest remain. How: `ls -1t` lists newest first, `tail -n +4` skips the first three and keeps the rest, and `xargs -r rm --` deletes those (`-r` means "do nothing if the list is empty", `--` means "everything after this is a file name"). The `${1:?...}` stopped the script with a message when the argument was missing. The names contain the date and time, so they sort correctly and never collide.

## Running scripts on a schedule: cron

**cron** is a background program that runs commands at set times. Each user has a table, edited with `crontab -e`. One line per job:

```text
minute  hour  day-of-month  month  day-of-week  command
```

| Example | Meaning |
|---|---|
| `*/5 * * * * cmd` | Every 5 minutes |
| `0 3 * * * cmd` | Every day at 03:00 |
| `30 2 * * 1 cmd` | Every Monday at 02:30 |
| `@reboot cmd` | Once, when the machine starts |

A `*` means "every". A full line for the log report:

```text
*/5 * * * * /home/alice/logreport.sh /var/log/nginx/access.log >> /home/alice/report.txt 2>&1
```

Check the table with `crontab -l`. If a line has a mistake, `crontab` refuses it: a minute of `61`, for example, gives `bad minute` and `errors in crontab file, can't install`. Three rules for cron jobs:

1. Use **absolute paths** for everything. Cron starts with a tiny `PATH`, and your current folder is not the one you expect.
2. Send the output somewhere (`>> file 2>&1`). Otherwise it is lost.
3. Test the exact command in a terminal first.

## Debugging a script

Run it with `bash -x` and the shell prints every command **after** it has done all rewriting, with a `+` in front:

```text
$ bash -x -c 'n=3; echo $((n * 2))'
+ n=3
+ echo 6
6
```

You see exactly what each line became. For bigger scripts, install `shellcheck` (`sudo apt install -y shellcheck`) and run `shellcheck script.sh`. It finds quoting mistakes and other traps for you.

## Lab

1. Write `greet.sh` that takes a name as its first argument and prints `Hello, NAME`. If no name is given, use the value of `$USER`.
2. Write `filetype.sh` that, for each argument, says whether it is a file, a folder or missing (extend `check.sh`). Exit with 1 if any argument is missing.
3. Write `cleanup.sh DIR DAYS` that lists the files in `DIR` not changed for more than `DAYS` days (use `find ... -mtime`). It must delete nothing unless you add a third argument `--yes`. Use `set -euo pipefail` and check the arguments.
4. Extend `logreport.sh` to print the three most requested paths as well.
5. Schedule the log report with cron for every minute, wait three minutes, and check that `report.txt` has three entries. Then remove the job with `crontab -r`.

<details>
<summary>Hints</summary>

1. `name=${1:-$USER}` then `echo "Hello, $name"`.
2. Keep a variable `missing=0`, set it to 1 in the `else` branch, and `exit "$missing"` at the end.
3. `find "$dir" -type f -mtime +"$days" -print` lists. Only when `"${3:-}" = "--yes"`, use `-delete` instead of `-print`.
4. `awk '{print $7}' "$log" | sort | uniq -c | sort -rn | head -n 3`.
5. The line is `* * * * * /full/path/logreport.sh /full/path/access.log >> /full/path/report.txt 2>&1`.

</details>

## Mistakes people make

- Putting spaces around `=` in an assignment. `name = "Alice"` runs a command called `name`.
- Forgetting to quote `"$var"`, so values with spaces split into several words.
- Forgetting `[ ... ]` needs spaces inside. `[-f x]` is a command that does not exist.
- Using `=` in `[ ]` for numbers. Use `-eq` for numbers and `=` for text.
- Writing scripts without `set -euo pipefail`, and finding out the hard way that a failed step was ignored.
- Running a cron job with relative paths.
- Editing a script that cron is running, without testing it first.

## Checkpoint

1. What does the shebang line do, and who reads it?
2. Why does `ls $f` fail when `f="my file.txt"`, and what is the fix?
3. In `if [ -d "$p" ]`, what is `[`, and what does the shell test to decide true or false?
4. What do the three options of `set -euo pipefail` do?
5. A script runs `seq 1 1000000 | head -n 1` with `pipefail` and `-e`. Why does it stop, and with what exit code?
6. Why must a cron job use absolute paths?

<details>
<summary>Answers</summary>

1. It names the program that should run the script. The kernel reads it during `execve` (`fs/binfmt_script.c`) and runs that program with the script as an argument.
2. Unquoted, `$f` is split into two words, `my` and `file.txt`. The fix is `ls "$f"`.
3. `[` is an ordinary command (a shell builtin, also called `test`). The shell looks at its exit code: 0 is true, anything else is false.
4. `-e` stops the script at the first failing command. `-u` makes unset variables an error. `pipefail` makes a pipeline fail if any stage fails.
5. `head` quits after one line, so `seq` is killed by SIGPIPE (signal 13). With `pipefail` the pipeline fails, and `-e` ends the script. The exit code is 128 + 13 = 141.
6. Cron starts the job with a short `PATH` and in a different folder than your terminal, so relative paths and commands it cannot find will fail.

</details>

## What comes next

You can now automate. Next you need software to automate with. In Part 10 you meet **packages**: how Linux installs, updates and removes programs, what a repository is, and what it means to build a program from source.
